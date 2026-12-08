/**
 * DeskSide Academy (gironagency.com) — Enterprise LMS API Worker
 */

const SESSION_COOKIE = "dsa_session";
const SESSION_TTL_SEC = 60 * 60 * 24 * 30; // 30 days
const PBKDF2_ITERATIONS = 100000;

// ---------------------------------------------------------------------------
// Response & Crypto Utilities (Stateless per request)
// ---------------------------------------------------------------------------

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function err(message, status = 400, details = undefined) {
  return json({ ok: false, error: message, ...(details ? { details } : {}) }, status);
}

function bytesToHex(buf) {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomHex(byteLen = 32) {
  const b = new Uint8Array(byteLen);
  crypto.getRandomValues(b);
  return bytesToHex(b);
}

async function sha256Hex(str) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return bytesToHex(digest);
}

async function hashPassword(password, saltHex = null) {
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    key,
    256
  );
  return { hashHex: bytesToHex(derived), saltHex: bytesToHex(salt) };
}

async function verifyPassword(password, storedHashHex, storedSaltHex) {
  const { hashHex } = await hashPassword(password, storedSaltHex);
  const a = hexToBytes(hashHex);
  const b = hexToBytes(storedHashHex);
  if (a.byteLength !== b.byteLength) return false;
  return crypto.subtle.timingSafeEqual(a, b);
}

async function signCertificatePayload(payloadStr, secret) {
  const keyMaterial = secret || "deskside-academy-fallback-signing-key";
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(keyMaterial),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadStr));
  return bytesToHex(sig);
}

async function verifyCertificateSignature(payloadStr, providedHex, secret) {
  const expectedHex = await signCertificatePayload(payloadStr, secret);
  if (!providedHex || providedHex.length !== expectedHex.length) return false;
  return crypto.subtle.timingSafeEqual(hexToBytes(providedHex), hexToBytes(expectedHex));
}

function parseCookies(request) {
  const header = request.headers.get("Cookie") || "";
  const map = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      map[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return map;
}

function makeSessionCookie(token, maxAge = SESSION_TTL_SEC) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

async function readJsonBody(request, maxBytes = 250000) {
  const cl = Number(request.headers.get("content-length") || 0);
  if (cl > maxBytes) throw new Error("Payload too large");
  const text = await request.text();
  if (text.length > maxBytes) throw new Error("Payload too large");
  if (!text.trim()) return {};
  return JSON.parse(text);
}

function csvEscape(v) {
  const s = v == null ? "" : String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

// ---------------------------------------------------------------------------
// Auth & Gamification Helpers
// ---------------------------------------------------------------------------

async function getSessionUser(request, env) {
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE];
  if (!rawToken) return null;
  const tokenHash = await sha256Hex(rawToken);
  const row = await env.ACADEMY_DB.prepare(`
    SELECT u.id, u.email, u.full_name, u.job_title, u.role, u.org_id, u.xp, u.streak_days, u.last_active_date,
           o.name AS org_name, o.slug AS org_slug, o.plan_tier AS org_plan_tier, o.seat_limit AS org_seat_limit
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN organizations o ON o.id = u.org_id
    WHERE s.token_hash = ? AND s.expires_at > datetime('now')
  `).bind(tokenHash).first();
  return row || null;
}

async function createSession(userId, env) {
  const rawToken = randomHex(32);
  const tokenHash = await sha256Hex(rawToken);
  await env.ACADEMY_DB.prepare(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, datetime('now', '+30 days'))`
  ).bind(tokenHash, userId).run();
  return rawToken;
}

async function awardXpAndStreak(userId, xpDelta, env) {
  const u = await env.ACADEMY_DB.prepare(
    `SELECT xp, streak_days, last_active_date, date('now') AS today, date('now', '-1 day') AS yesterday FROM users WHERE id = ?`
  ).bind(userId).first();
  if (!u) return;
  let newStreak = u.streak_days || 1;
  if (u.last_active_date === u.yesterday) newStreak += 1;
  else if (u.last_active_date !== u.today) newStreak = 1;
  await env.ACADEMY_DB.prepare(
    `UPDATE users SET xp = xp + ?, streak_days = ?, last_active_date = date('now') WHERE id = ?`
  ).bind(xpDelta, newStreak, userId).run();
}

async function issueCertificateRecord({ userId, recipientName, credentialType, targetSlug, credentialTitle, scorePct }, env) {
  // Check if user already holds this exact credential
  const existing = await env.ACADEMY_DB.prepare(
    `SELECT * FROM certificates WHERE user_id = ? AND credential_type = ? AND target_slug = ? ORDER BY issued_at DESC LIMIT 1`
  ).bind(userId, credentialType, targetSlug).first();
  if (existing && (scorePct == null || (existing.score_pct || 0) >= scorePct)) {
    return existing;
  }
  const certId = `DSA-2027-${randomHex(4).toUpperCase()}`;
  const issuedAt = new Date().toISOString().replace("T", " ").slice(0, 19);
  const payloadStr = `${certId}|${userId}|${credentialType}|${targetSlug}|${scorePct ?? ""}|${issuedAt}`;
  const sig = await signCertificatePayload(payloadStr, env.CERT_SIGNING_SECRET);
  await env.ACADEMY_DB.prepare(`
    INSERT INTO certificates (cert_id, user_id, recipient_name, credential_type, target_slug, credential_title, score_pct, signature_hmac, issued_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(certId, userId, recipientName, credentialType, targetSlug, credentialTitle, scorePct ?? null, sig, issuedAt).run();
  return {
    cert_id: certId,
    user_id: userId,
    recipient_name: recipientName,
    credential_type: credentialType,
    target_slug: targetSlug,
    credential_title: credentialTitle,
    score_pct: scorePct ?? null,
    signature_hmac: sig,
    issued_at: issuedAt,
  };
}

// ---------------------------------------------------------------------------
// Idempotent Enterprise Demo Workspace Seeder
// ---------------------------------------------------------------------------

async function ensureEnterpriseDemoWorkspace(env) {
  const demoEmail = "demo@gironagency.com";
  let demoUser = await env.ACADEMY_DB.prepare(`SELECT * FROM users WHERE email = ?`).bind(demoEmail).first();
  const orgId = "org_apex_global_demo";

  await env.ACADEMY_DB.prepare(`
    INSERT OR IGNORE INTO organizations (id, name, slug, plan_tier, seat_limit, sso_domain)
    VALUES (?, 'Apex Global Capital & AI Engineering', 'apex-global', 'enterprise', 50, 'apexglobal.io')
  `).bind(orgId).run();

  if (!demoUser) {
    const { hashHex, saltHex } = await hashPassword("DeskSideEnterprise2027!");
    const uid = "usr_demo_vp_admin";
    await env.ACADEMY_DB.prepare(`
      INSERT OR IGNORE INTO users (id, email, password_hash, password_salt, full_name, job_title, role, org_id, xp, streak_days)
      VALUES (?, ?, ?, ?, 'Jordan Vance, CFA', 'VP of AI Engineering & FP&A', 'org_admin', ?, 2480, 14)
    `).bind(uid, demoEmail, hashHex, saltHex, orgId).run();
    demoUser = await env.ACADEMY_DB.prepare(`SELECT * FROM users WHERE email = ?`).bind(demoEmail).first();

    // Seed 5 realistic enterprise cohort members
    const team = [
      ["usr_team_elena", "elena.rostova@apexglobal.io", "Elena Rostova", "Staff AI Architect", "learner", 3120, 21],
      ["usr_team_marcus", "marcus.chen@apexglobal.io", "Marcus Chen, MBA", "VP Financial Modeling", "learner", 2790, 16],
      ["usr_team_priya", "priya.nair@apexglobal.io", "Priya Nair", "Principal Data Engineer", "learner", 1940, 9],
      ["usr_team_david", "david.okafor@apexglobal.io", "David Okafor", "Quantitative Analyst", "learner", 1620, 7],
      ["usr_team_sofia", "sofia.mendes@apexglobal.io", "Sofia Mendes", "Cloud Security Lead", "learner", 1290, 5],
    ];
    for (const [id, email, name, title, role, xp, streak] of team) {
      await env.ACADEMY_DB.prepare(`
        INSERT OR IGNORE INTO users (id, email, password_hash, password_salt, full_name, job_title, role, org_id, xp, streak_days)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(id, email, hashHex, saltHex, name, title, role, orgId, xp, streak).run();
    }

    // Seed realistic org assignments
    const assignments = [
      ["asgn_1", "course", "claude-architect", "Claude Certified Architect — Foundations (CCAR-F)", "2027-01-31"],
      ["asgn_2", "course", "mba-financial-modeling", "MBA Financial Analysis & Wall Street Modeling", "2027-02-15"],
      ["asgn_3", "exam_track", "claude-ccar-f", "CCAR-F Proctored Mock Exam (>=72% Cut-Score)", "2027-01-31"],
      ["asgn_4", "lab_track", "claude-architect", "12 Production Claude Agentic & MCP Labs", "2027-02-28"],
    ];
    for (const [aid, ttype, tid, atitle, due] of assignments) {
      await env.ACADEMY_DB.prepare(`
        INSERT OR IGNORE INTO org_assignments (id, org_id, assigned_by, target_type, target_id, title, due_date)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).bind(aid, orgId, uid, ttype, tid, atitle, due).run();
    }

    // Seed enrollments for demo user & team
    const demoEnrolls = [
      [uid, "claude-architect", "active", 42, "L01_course-roadmap-pass-ccaf"],
      [uid, "mba-financial-modeling", "active", 36, "M47_03_Full_3Statement_Linkage_and_Cash_Bridge"],
      [uid, "claude-code-mastery", "completed", 100, "12_settings-hooks-and-plugins"],
      ["usr_team_elena", "claude-architect", "completed", 100, "L90_capstone"],
      ["usr_team_marcus", "mba-financial-modeling", "completed", 100, "M47_75"],
      ["usr_team_priya", "python-in-excel", "active", 74, "P48_45"],
      ["usr_team_david", "mba-financial-modeling", "active", 58, "M47_40"],
      ["usr_team_sofia", "claude-architect", "active", 48, "L40"],
    ];
    for (const [eu, cs, st, pct, cl] of demoEnrolls) {
      await env.ACADEMY_DB.prepare(`
        INSERT OR IGNORE INTO enrollments (user_id, course_slug, status, progress_pct, current_lesson_id)
        VALUES (?, ?, ?, ?, ?)
      `).bind(eu, cs, st, pct, cl).run();
    }

    // Seed demo lab passes & workbook passes
    const demoLabs = [
      [uid, "lab_01_bounded_stop_reason_loop", "claude-architect", "javascript"],
      [uid, "lab_02_tool_error_recovery", "claude-architect", "javascript"],
      [uid, "poly_sql_01_trim_lower", "polyglot-bootcamp", "sql"],
      ["usr_team_elena", "lab_01_bounded_stop_reason_loop", "claude-architect", "javascript"],
      ["usr_team_elena", "lab_05_pretooluse_security_hook", "claude-architect", "javascript"],
      ["usr_team_priya", "py49_ex_041_sqlite_fts_document_store", "python-bootcamp", "python"],
    ];
    for (let i = 0; i < demoLabs.length; i++) {
      const [lu, lid, ts, lang] = demoLabs[i];
      await env.ACADEMY_DB.prepare(`
        INSERT OR IGNORE INTO lab_submissions (id, user_id, lab_id, track_slug, language, code, passed, tests_passed, tests_total, runtime_ms)
        VALUES (?, ?, ?, ?, ?, '// Verified production solution', 1, 5, 5, 42)
      `).bind(`demo_lab_${i + 1}`, lu, lid, ts, lang).run();
    }

    // Seed verifiable flagship certificate for Jordan Vance
    const certId = "DSA-2027-DEMO0001";
    const issuedAt = "2026-12-06 14:00:00";
    const payloadStr = `${certId}|${uid}|exam|claude-ccar-f|92|${issuedAt}`;
    const sig = await signCertificatePayload(payloadStr, env.CERT_SIGNING_SECRET);
    await env.ACADEMY_DB.prepare(`
      INSERT OR IGNORE INTO certificates (cert_id, user_id, recipient_name, credential_type, target_slug, credential_title, score_pct, signature_hmac, issued_at)
      VALUES (?, ?, 'Jordan Vance, CFA', 'exam', 'claude-ccar-f', 'Claude Certified Architect — Foundations (CCAR-F)', 92, ?, ?)
    `).bind(certId, uid, sig, issuedAt).run();
  }
  return demoUser;
}

// ---------------------------------------------------------------------------
// API Router
// ---------------------------------------------------------------------------

async function handleApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (!env.ACADEMY_DB) {
    return err("Service temporarily unavailable.", 500);
  }

  // 1. Health & Platform Telemetry
  if (path === "/api/health" && method === "GET") {
    const t0 = Date.now();
    const [tracks, qs, users, certs, orgs] = await Promise.all([
      env.ACADEMY_DB.prepare(`SELECT COUNT(*) AS c FROM exam_tracks`).first(),
      env.ACADEMY_DB.prepare(`SELECT COUNT(*) AS c FROM exam_questions`).first(),
      env.ACADEMY_DB.prepare(`SELECT COUNT(*) AS c FROM users`).first(),
      env.ACADEMY_DB.prepare(`SELECT COUNT(*) AS c FROM certificates`).first(),
      env.ACADEMY_DB.prepare(`SELECT COUNT(*) AS c FROM organizations`).first(),
    ]);
    return json({
      ok: true,
      platform: "DeskSide Academy",
      status: "operational",
      latency_ms: Date.now() - t0,
      counts: {
        exam_tracks: tracks?.c || 0,
        exam_questions: qs?.c || 0,
        users: users?.c || 0,
        certificates: certs?.c || 0,
        organizations: orgs?.c || 0,
      },
      timestamp: new Date().toISOString(),
    });
  }

  // 2. Authentication Routes
  if (path === "/api/auth/me" && method === "GET") {
    const user = await getSessionUser(request, env);
    return json({ ok: true, user });
  }

  if (path === "/api/auth/register" && method === "POST") {
    const body = await readJsonBody(request);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const fullName = String(body.fullName || body.full_name || "").trim();
    const jobTitle = String(body.jobTitle || body.job_title || "AI & Finance Practitioner").trim().slice(0, 80);
    const orgSlug = String(body.orgSlug || "").trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("Please enter a valid work or personal email address.");
    if (password.length < 8) return err("Password must be at least 8 characters.");
    if (fullName.length < 2) return err("Please enter your full name.");

    const exists = await env.ACADEMY_DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(email).first();
    if (exists) return err("An account with this email already exists. Please sign in.", 409);

    let orgId = null;
    if (orgSlug) {
      const org = await env.ACADEMY_DB.prepare(`SELECT id FROM organizations WHERE slug = ?`).bind(orgSlug).first();
      if (org) orgId = org.id;
    }

    const userId = `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const { hashHex, saltHex } = await hashPassword(password);
    await env.ACADEMY_DB.prepare(`
      INSERT INTO users (id, email, password_hash, password_salt, full_name, job_title, role, org_id, xp, streak_days)
      VALUES (?, ?, ?, ?, ?, ?, 'learner', ?, 50, 1)
    `).bind(userId, email, hashHex, saltHex, fullName.slice(0, 80), jobTitle, orgId).run();

    const token = await createSession(userId, env);
    const user = await env.ACADEMY_DB.prepare(
      `SELECT id, email, full_name, job_title, role, org_id, xp, streak_days FROM users WHERE id = ?`
    ).bind(userId).first();
    return json({ ok: true, user }, 201, { "Set-Cookie": makeSessionCookie(token) });
  }

  if (path === "/api/auth/login" && method === "POST") {
    const body = await readJsonBody(request);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!email || !password) return err("Email and password are required.");

    const u = await env.ACADEMY_DB.prepare(`SELECT * FROM users WHERE email = ?`).bind(email).first();
    if (!u) return err("Invalid email or password.", 401);

    const valid = await verifyPassword(password, u.password_hash, u.password_salt);
    if (!valid) return err("Invalid email or password.", 401);

    ctx.waitUntil(awardXpAndStreak(u.id, 0, env));
    const token = await createSession(u.id, env);
    return json(
      {
        ok: true,
        user: {
          id: u.id,
          email: u.email,
          full_name: u.full_name,
          job_title: u.job_title,
          role: u.role,
          org_id: u.org_id,
          xp: u.xp,
          streak_days: u.streak_days,
        },
      },
      200,
      { "Set-Cookie": makeSessionCookie(token) }
    );
  }

  if (path === "/api/auth/demo" && method === "POST") {
    const demoUser = await ensureEnterpriseDemoWorkspace(env);
    const token = await createSession(demoUser.id, env);
    return json(
      {
        ok: true,
        user: {
          id: demoUser.id,
          email: demoUser.email,
          full_name: demoUser.full_name,
          job_title: demoUser.job_title,
          role: demoUser.role,
          org_id: demoUser.org_id,
          xp: demoUser.xp,
          streak_days: demoUser.streak_days,
          org_name: "Apex Global Capital & AI Engineering",
        },
      },
      200,
      { "Set-Cookie": makeSessionCookie(token) }
    );
  }

  if (path === "/api/auth/logout" && method === "POST") {
    const cookies = parseCookies(request);
    if (cookies[SESSION_COOKIE]) {
      const th = await sha256Hex(cookies[SESSION_COOKIE]);
      await env.ACADEMY_DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(th).run();
    }
    return json({ ok: true }, 200, { "Set-Cookie": makeSessionCookie("", 0) });
  }

  // 3. Learner Dashboard Aggregator
  if (path === "/api/dashboard" && method === "GET") {
    const user = await getSessionUser(request, env);
    if (!user) return err("Authentication required.", 401);

    const [enrollments, lessonCounts, labsPassed, wbPassed, attempts, dueReviews, certs, notes, orgAssignments] = await Promise.all([
      env.ACADEMY_DB.prepare(`SELECT * FROM enrollments WHERE user_id = ? ORDER BY enrolled_at DESC`).bind(user.id).all(),
      env.ACADEMY_DB.prepare(`SELECT course_slug, COUNT(*) AS completed_lessons, SUM(seconds_spent) AS total_sec FROM lesson_progress WHERE user_id = ? AND status = 'completed' GROUP BY course_slug`).bind(user.id).all(),
      env.ACADEMY_DB.prepare(`SELECT lab_id, track_slug, language, MAX(passed) AS passed, MAX(submitted_at) AS last_at FROM lab_submissions WHERE user_id = ? GROUP BY lab_id`).bind(user.id).all(),
      env.ACADEMY_DB.prepare(`SELECT workbook_id, COUNT(DISTINCT step_id) AS steps_passed FROM spreadsheet_submissions WHERE user_id = ? AND passed = 1 GROUP BY workbook_id`).bind(user.id).all(),
      env.ACADEMY_DB.prepare(`
        SELECT a.id, a.track_slug, t.title AS track_title, t.exam_code, a.mode, a.total_questions, a.correct_count, a.score_pct, a.passed, a.domain_breakdown_json, a.completed_at
        FROM exam_attempts a
        JOIN exam_tracks t ON t.slug = a.track_slug
        WHERE a.user_id = ? AND a.completed_at IS NOT NULL
        ORDER BY a.completed_at DESC LIMIT 20
      `).bind(user.id).all(),
      env.ACADEMY_DB.prepare(`SELECT COUNT(*) AS c FROM spaced_repetition WHERE user_id = ? AND next_review_at <= datetime('now')`).bind(user.id).first(),
      env.ACADEMY_DB.prepare(`SELECT * FROM certificates WHERE user_id = ? ORDER BY issued_at DESC`).bind(user.id).all(),
      env.ACADEMY_DB.prepare(`SELECT * FROM lesson_notes WHERE user_id = ? ORDER BY updated_at DESC LIMIT 20`).bind(user.id).all(),
      user.org_id
        ? env.ACADEMY_DB.prepare(`SELECT * FROM org_assignments WHERE org_id = ? ORDER BY due_date ASC`).bind(user.org_id).all()
        : Promise.resolve({ results: [] }),
    ]);

    return json({
      ok: true,
      user,
      enrollments: enrollments.results || [],
      lessonCounts: lessonCounts.results || [],
      labs: labsPassed.results || [],
      workbooks: wbPassed.results || [],
      attempts: attempts.results || [],
      dueReviews: dueReviews?.c || 0,
      certificates: certs.results || [],
      notes: notes.results || [],
      orgAssignments: orgAssignments.results || [],
    });
  }

  // 4. Course Enrollments, Lesson Progress & Notes
  if (path === "/api/enrollments" && method === "POST") {
    const user = await getSessionUser(request, env);
    if (!user) return err("Sign in to enroll and sync your progress across devices.", 401);
    const body = await readJsonBody(request);
    const courseSlug = String(body.courseSlug || "").trim();
    const currentLessonId = body.currentLessonId ? String(body.currentLessonId).slice(0, 120) : null;
    if (!courseSlug) return err("courseSlug is required.");

    await env.ACADEMY_DB.prepare(`
      INSERT INTO enrollments (user_id, course_slug, current_lesson_id)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id, course_slug) DO UPDATE SET current_lesson_id = COALESCE(excluded.current_lesson_id, enrollments.current_lesson_id)
    `).bind(user.id, courseSlug, currentLessonId).run();
    return json({ ok: true, courseSlug });
  }

  const progMatch = path.match(/^\/api\/progress\/([a-z0-9-]+)$/);
  if (progMatch && method === "GET") {
    const user = await getSessionUser(request, env);
    if (!user) return json({ ok: true, authenticated: false, lessons: [], notes: [] });
    const courseSlug = progMatch[1];
    const [lessons, notes, enrollment] = await Promise.all([
      env.ACADEMY_DB.prepare(`SELECT * FROM lesson_progress WHERE user_id = ? AND course_slug = ?`).bind(user.id, courseSlug).all(),
      env.ACADEMY_DB.prepare(`SELECT * FROM lesson_notes WHERE user_id = ? AND course_slug = ? ORDER BY updated_at DESC`).bind(user.id, courseSlug).all(),
      env.ACADEMY_DB.prepare(`SELECT * FROM enrollments WHERE user_id = ? AND course_slug = ?`).bind(user.id, courseSlug).first(),
    ]);
    return json({ ok: true, authenticated: true, enrollment, lessons: lessons.results || [], notes: notes.results || [] });
  }

  if (path === "/api/progress/lesson" && method === "POST") {
    const user = await getSessionUser(request, env);
    if (!user) return err("Sign in to save lesson progress.", 401);
    const body = await readJsonBody(request);
    const courseSlug = String(body.courseSlug || "").trim();
    const lessonId = String(body.lessonId || "").trim();
    const status = body.status === "completed" ? "completed" : "in_progress";
    const scenesViewed = Math.max(1, Number(body.scenesViewed || 1));
    const totalScenes = Math.max(1, Number(body.totalScenes || 1));
    const totalCourseLessons = Math.max(1, Number(body.totalCourseLessons || 1));
    const secondsSpent = Math.max(0, Math.min(7200, Number(body.secondsSpent || 30)));
    if (!courseSlug || !lessonId) return err("courseSlug and lessonId are required.");

    const prev = await env.ACADEMY_DB.prepare(
      `SELECT status FROM lesson_progress WHERE user_id = ? AND course_slug = ? AND lesson_id = ?`
    ).bind(user.id, courseSlug, lessonId).first();

    await env.ACADEMY_DB.prepare(`
      INSERT INTO lesson_progress (user_id, course_slug, lesson_id, status, scenes_viewed, total_scenes, seconds_spent, completed_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 'completed' THEN datetime('now') ELSE NULL END, datetime('now'))
      ON CONFLICT(user_id, course_slug, lesson_id) DO UPDATE SET
        status = CASE WHEN lesson_progress.status = 'completed' THEN 'completed' ELSE excluded.status END,
        scenes_viewed = MAX(lesson_progress.scenes_viewed, excluded.scenes_viewed),
        total_scenes = excluded.total_scenes,
        seconds_spent = lesson_progress.seconds_spent + excluded.seconds_spent,
        completed_at = COALESCE(lesson_progress.completed_at, excluded.completed_at),
        updated_at = datetime('now')
    `).bind(user.id, courseSlug, lessonId, status, scenesViewed, totalScenes, secondsSpent, status).run();

    // Update enrollment progress percentage
    const cntRow = await env.ACADEMY_DB.prepare(
      `SELECT COUNT(*) AS c FROM lesson_progress WHERE user_id = ? AND course_slug = ? AND status = 'completed'`
    ).bind(user.id, courseSlug).first();
    const completedCount = cntRow?.c || 0;
    const pct = Math.min(100, Math.round((completedCount / totalCourseLessons) * 100));

    await env.ACADEMY_DB.prepare(`
      INSERT INTO enrollments (user_id, course_slug, status, progress_pct, current_lesson_id)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id, course_slug) DO UPDATE SET
        progress_pct = MAX(enrollments.progress_pct, excluded.progress_pct),
        status = CASE WHEN excluded.progress_pct >= 100 THEN 'completed' ELSE enrollments.status END,
        current_lesson_id = excluded.current_lesson_id
    `).bind(user.id, courseSlug, pct >= 100 ? "completed" : "active", pct, lessonId).run();

    let xpAwarded = 0;
    if (status === "completed" && (!prev || prev.status !== "completed")) {
      xpAwarded = 25;
      ctx.waitUntil(awardXpAndStreak(user.id, xpAwarded, env));
    }

    return json({ ok: true, completedCount, progressPct: pct, xpAwarded });
  }

  if (path === "/api/notes" && method === "POST") {
    const user = await getSessionUser(request, env);
    if (!user) return err("Sign in to save personal notes.", 401);
    const body = await readJsonBody(request);
    const courseSlug = String(body.courseSlug || "").trim();
    const lessonId = String(body.lessonId || "").trim();
    const sceneIndex = Math.max(0, Number(body.sceneIndex || 0));
    const noteText = String(body.noteText || "").trim().slice(0, 4000);
    if (!courseSlug || !lessonId || !noteText) return err("courseSlug, lessonId, and noteText are required.");

    const noteId = `note_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
    await env.ACADEMY_DB.prepare(`
      INSERT INTO lesson_notes (id, user_id, course_slug, lesson_id, scene_index, note_text)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(noteId, user.id, courseSlug, lessonId, sceneIndex, noteText).run();
    return json({ ok: true, id: noteId, note_text: noteText, scene_index: sceneIndex, updated_at: new Date().toISOString() }, 201);
  }

  const noteDelMatch = path.match(/^\/api\/notes\/([a-zA-Z0-9_-]+)$/);
  if (noteDelMatch && method === "DELETE") {
    const user = await getSessionUser(request, env);
    if (!user) return err("Authentication required.", 401);
    await env.ACADEMY_DB.prepare(`DELETE FROM lesson_notes WHERE id = ? AND user_id = ?`).bind(noteDelMatch[1], user.id).run();
    return json({ ok: true });
  }

  // 5. Coding Labs Submissions
  if (path === "/api/labs/progress" && method === "GET") {
    const user = await getSessionUser(request, env);
    if (!user) return json({ ok: true, authenticated: false, submissions: [] });
    const rows = await env.ACADEMY_DB.prepare(`
      SELECT lab_id, track_slug, language, code, passed, tests_passed, tests_total, runtime_ms, submitted_at
      FROM lab_submissions
      WHERE id IN (
        SELECT MAX(id) FROM lab_submissions WHERE user_id = ? GROUP BY lab_id
      )
    `).bind(user.id).all();
    // Also fetch all passed lab IDs accurately
    const passedRows = await env.ACADEMY_DB.prepare(
      `SELECT DISTINCT lab_id FROM lab_submissions WHERE user_id = ? AND passed = 1`
    ).bind(user.id).all();
    return json({
      ok: true,
      authenticated: true,
      passedIds: (passedRows.results || []).map((r) => r.lab_id),
      latest: rows.results || [],
    });
  }

  if (path === "/api/labs/submit" && method === "POST") {
    const user = await getSessionUser(request, env);
    if (!user) return json({ ok: true, savedToCloud: false, message: "Sign in to save lab submissions to your profile." });
    const body = await readJsonBody(request);
    const labId = String(body.labId || "").slice(0, 120);
    const trackSlug = String(body.trackSlug || "general").slice(0, 80);
    const language = String(body.language || "python").slice(0, 32);
    const code = String(body.code || "").slice(0, 40000);
    const passed = body.passed ? 1 : 0;
    const testsPassed = Math.max(0, Number(body.testsPassed || 0));
    const testsTotal = Math.max(0, Number(body.testsTotal || 0));
    const runtimeMs = Math.max(0, Number(body.runtimeMs || 0));
    if (!labId) return err("labId is required.");

    const priorPass = await env.ACADEMY_DB.prepare(
      `SELECT 1 FROM lab_submissions WHERE user_id = ? AND lab_id = ? AND passed = 1 LIMIT 1`
    ).bind(user.id, labId).first();

    const subId = `lsub_${Date.now()}_${randomHex(4)}`;
    await env.ACADEMY_DB.prepare(`
      INSERT INTO lab_submissions (id, user_id, lab_id, track_slug, language, code, passed, tests_passed, tests_total, runtime_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(subId, user.id, labId, trackSlug, language, code, passed, testsPassed, testsTotal, runtimeMs).run();

    let xpAwarded = 0;
    if (passed && !priorPass) {
      xpAwarded = 40;
      ctx.waitUntil(awardXpAndStreak(user.id, xpAwarded, env));
    }
    return json({ ok: true, savedToCloud: true, id: subId, xpAwarded });
  }

  // 6. Live Spreadsheet Financial Modeling Submissions
  if (path === "/api/workbooks/progress" && method === "GET") {
    const user = await getSessionUser(request, env);
    if (!user) return json({ ok: true, authenticated: false, completed: [] });
    const rows = await env.ACADEMY_DB.prepare(`
      SELECT workbook_id, step_id, cell_ref, submitted_formula, evaluated_value, passed, submitted_at
      FROM spreadsheet_submissions
      WHERE user_id = ? AND passed = 1
      ORDER BY submitted_at DESC
    `).bind(user.id).all();
    return json({ ok: true, authenticated: true, completed: rows.results || [] });
  }

  if (path === "/api/workbooks/submit" && method === "POST") {
    const user = await getSessionUser(request, env);
    if (!user) return json({ ok: true, savedToCloud: false });
    const body = await readJsonBody(request);
    const workbookId = String(body.workbookId || "").slice(0, 120);
    const stepId = Number(body.stepId || 1);
    const cellRef = String(body.cellRef || "").slice(0, 32);
    const submittedFormula = String(body.submittedFormula || "").slice(0, 500);
    const evaluatedValue = body.evaluatedValue != null ? String(body.evaluatedValue).slice(0, 100) : null;
    const passed = body.passed ? 1 : 0;
    if (!workbookId) return err("workbookId is required.");

    const prior = await env.ACADEMY_DB.prepare(
      `SELECT 1 FROM spreadsheet_submissions WHERE user_id = ? AND workbook_id = ? AND step_id = ? AND passed = 1 LIMIT 1`
    ).bind(user.id, workbookId, stepId).first();

    const sid = `wsub_${Date.now()}_${randomHex(4)}`;
    await env.ACADEMY_DB.prepare(`
      INSERT INTO spreadsheet_submissions (id, user_id, workbook_id, step_id, cell_ref, submitted_formula, evaluated_value, passed)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(sid, user.id, workbookId, stepId, cellRef, submittedFormula, evaluatedValue, passed).run();

    let xpAwarded = 0;
    if (passed && !prior) {
      xpAwarded = 35;
      ctx.waitUntil(awardXpAndStreak(user.id, xpAwarded, env));
    }
    return json({ ok: true, savedToCloud: true, id: sid, xpAwarded });
  }

  // 7. Real D1 Certification Exam Engine (26 Tracks, Thousands of Real Questions)
  if (path === "/api/exams/tracks" && method === "GET") {
    const user = await getSessionUser(request, env);
    const tracks = await env.ACADEMY_DB.prepare(
      `SELECT * FROM exam_tracks ORDER BY CASE vendor WHEN 'Anthropic' THEN 1 WHEN 'ISACA' THEN 2 WHEN 'FINRA' THEN 3 WHEN 'ServiceNow' THEN 4 WHEN 'DeskSide Finance' THEN 5 WHEN 'DeskSide AI' THEN 6 WHEN 'AWS' THEN 7 WHEN 'Microsoft' THEN 8 WHEN 'CompTIA' THEN 9 WHEN 'Google Cloud' THEN 10 WHEN 'Databricks' THEN 11 WHEN 'Snowflake' THEN 12 WHEN 'NVIDIA' THEN 13 WHEN 'IAPP' THEN 14 WHEN 'Linux Foundation' THEN 15 WHEN 'CNCF' THEN 16 WHEN 'HashiCorp' THEN 17 WHEN 'GitHub' THEN 18 WHEN 'Python Institute' THEN 19 WHEN 'Oracle' THEN 20 WHEN 'MongoDB' THEN 21 ELSE 22 END, title`
    ).all();

    let bestByTrack = {};
    let dueByTrack = {};
    if (user) {
      const [bests, dues] = await Promise.all([
        env.ACADEMY_DB.prepare(`SELECT track_slug, MAX(score_pct) AS best_score, COUNT(*) AS attempts FROM exam_attempts WHERE user_id = ? AND completed_at IS NOT NULL GROUP BY track_slug`).bind(user.id).all(),
        env.ACADEMY_DB.prepare(`SELECT track_slug, COUNT(*) AS due_count FROM spaced_repetition WHERE user_id = ? AND next_review_at <= datetime('now') GROUP BY track_slug`).bind(user.id).all(),
      ]);
      for (const r of bests.results || []) bestByTrack[r.track_slug] = r;
      for (const r of dues.results || []) dueByTrack[r.track_slug] = r.due_count;
    }

    const enriched = (tracks.results || []).map((t) => ({
      ...t,
      best_score: bestByTrack[t.slug]?.best_score ?? null,
      attempts: bestByTrack[t.slug]?.attempts ?? 0,
      due_reviews: dueByTrack[t.slug] ?? 0,
    }));
    return json({ ok: true, tracks: enriched });
  }

  if (path === "/api/exams/start" && method === "POST") {
    const user = await getSessionUser(request, env);
    const body = await readJsonBody(request);
    const trackSlug = String(body.trackSlug || "").trim();
    const mode = ["proctored", "practice", "spaced_rep"].includes(body.mode) ? body.mode : "practice";
    const count = Math.max(5, Math.min(60, Number(body.count || 15)));
    const domainFilter = body.domain ? String(body.domain).trim() : null;

    const track = await env.ACADEMY_DB.prepare(`SELECT * FROM exam_tracks WHERE slug = ?`).bind(trackSlug).first();
    if (!track) return err("Certification track not found.", 404);

    let qRows = [];
    if (mode === "spaced_rep" && user) {
      const due = await env.ACADEMY_DB.prepare(`
        SELECT q.id, q.domain, q.difficulty, q.question_text, q.options_json, q.is_multi
        FROM spaced_repetition sr
        JOIN exam_questions q ON q.id = sr.question_id
        WHERE sr.user_id = ? AND sr.track_slug = ?
        ORDER BY sr.next_review_at ASC
        LIMIT ?
      `).bind(user.id, trackSlug, count).all();
      qRows = due.results || [];
    }

    if (qRows.length < count) {
      const existingIds = new Set(qRows.map((x) => x.id));
      const needed = count - qRows.length;
      const stmt = domainFilter
        ? env.ACADEMY_DB.prepare(
            `SELECT id, domain, difficulty, question_text, options_json, is_multi FROM exam_questions WHERE track_slug = ? AND domain = ? ORDER BY RANDOM() LIMIT ?`
          ).bind(trackSlug, domainFilter, needed + existingIds.size)
        : env.ACADEMY_DB.prepare(
            `SELECT id, domain, difficulty, question_text, options_json, is_multi FROM exam_questions WHERE track_slug = ? ORDER BY RANDOM() LIMIT ?`
          ).bind(trackSlug, needed + existingIds.size);
      const extra = await stmt.all();
      for (const row of extra.results || []) {
        if (!existingIds.has(row.id) && qRows.length < count) {
          existingIds.add(row.id);
          qRows.push(row);
        }
      }
    }

    if (qRows.length === 0) return err("No questions available for this track yet.", 404);

    const attemptId = `att_${Date.now()}_${randomHex(4)}`;
    const qIds = qRows.map((q) => q.id);
    await env.ACADEMY_DB.prepare(`
      INSERT INTO exam_attempts (id, user_id, track_slug, mode, question_ids_json, total_questions)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(attemptId, user?.id || null, trackSlug, mode, JSON.stringify(qIds), qIds.length).run();

    // Never expose correct_indices_json or explanation on exam start (server-graded integrity!)
    const clientQuestions = qRows.map((q, idx) => ({
      index: idx,
      id: q.id,
      domain: q.domain,
      difficulty: q.difficulty,
      question: q.question_text,
      options: JSON.parse(q.options_json),
      is_multi: Boolean(q.is_multi),
    }));

    return json({
      ok: true,
      attemptId,
      mode,
      track,
      questions: clientQuestions,
    });
  }

  if (path === "/api/exams/check-question" && method === "POST") {
    const user = await getSessionUser(request, env);
    const body = await readJsonBody(request);
    const questionId = String(body.questionId || "");
    const selected = Array.isArray(body.selected) ? body.selected.map(Number).sort((a, b) => a - b) : [Number(body.selected)];
    const q = await env.ACADEMY_DB.prepare(`SELECT * FROM exam_questions WHERE id = ?`).bind(questionId).first();
    if (!q) return err("Question not found.", 404);
    const correct = JSON.parse(q.correct_indices_json).map(Number).sort((a, b) => a - b);
    const isCorrect = selected.length === correct.length && selected.every((v, i) => v === correct[i]);

    if (user) {
      ctx.waitUntil(updateSpacedRepetition(user.id, q.id, q.track_slug, isCorrect, env));
    }
    return json({
      ok: true,
      isCorrect,
      correctIndices: correct,
      explanation: q.explanation,
      domain: q.domain,
    });
  }

  if (path === "/api/exams/submit" && method === "POST") {
    const user = await getSessionUser(request, env);
    const body = await readJsonBody(request);
    const attemptId = String(body.attemptId || "");
    const answers = body.answers && typeof body.answers === "object" ? body.answers : {};
    const durationSec = Math.max(0, Math.min(28800, Number(body.durationSec || 0)));

    const attempt = await env.ACADEMY_DB.prepare(`SELECT * FROM exam_attempts WHERE id = ?`).bind(attemptId).first();
    if (!attempt) return err("Exam attempt not found.", 404);
    const track = await env.ACADEMY_DB.prepare(`SELECT * FROM exam_tracks WHERE slug = ?`).bind(attempt.track_slug).first();

    const qIds = JSON.parse(attempt.question_ids_json);
    const placeholders = qIds.map(() => "?").join(",");
    const qRes = await env.ACADEMY_DB.prepare(
      `SELECT * FROM exam_questions WHERE id IN (${placeholders})`
    ).bind(...qIds).all();
    const qMap = new Map((qRes.results || []).map((q) => [q.id, q]));

    let correctCount = 0;
    const domainStats = {};
    const review = [];

    for (const qid of qIds) {
      const q = qMap.get(qid);
      if (!q) continue;
      const correct = JSON.parse(q.correct_indices_json).map(Number).sort((a, b) => a - b);
      const rawAns = answers[qid];
      const chosen = Array.isArray(rawAns)
        ? rawAns.map(Number).sort((a, b) => a - b)
        : rawAns != null && rawAns !== ""
        ? [Number(rawAns)]
        : [];
      const isCorrect = chosen.length === correct.length && chosen.every((v, i) => v === correct[i]);
      if (isCorrect) correctCount += 1;

      if (!domainStats[q.domain]) domainStats[q.domain] = { domain: q.domain, correct: 0, total: 0 };
      domainStats[q.domain].total += 1;
      if (isCorrect) domainStats[q.domain].correct += 1;

      review.push({
        id: q.id,
        domain: q.domain,
        question: q.question_text,
        options: JSON.parse(q.options_json),
        selected: chosen,
        correctIndices: correct,
        isCorrect,
        explanation: q.explanation,
      });
    }

    const total = Math.max(1, review.length);
    const scorePct = Math.round((correctCount / total) * 100);
    const passThreshold = track?.pass_score || 72;
    const passed = scorePct >= passThreshold ? 1 : 0;
    const domainBreakdown = Object.values(domainStats).map((d) => ({
      ...d,
      pct: Math.round((d.correct / Math.max(1, d.total)) * 100),
    }));

    await env.ACADEMY_DB.prepare(`
      UPDATE exam_attempts
      SET user_id = COALESCE(user_id, ?), answers_json = ?, correct_count = ?, score_pct = ?, passed = ?,
          domain_breakdown_json = ?, duration_sec = ?, completed_at = datetime('now')
      WHERE id = ?
    `).bind(
      user?.id || null,
      JSON.stringify(answers),
      correctCount,
      scorePct,
      passed,
      JSON.stringify(domainBreakdown),
      durationSec,
      attemptId
    ).run();

    let issuedCert = null;
    if (user) {
      // Update SM-2 spaced repetition in background
      ctx.waitUntil((async () => {
        for (const r of review) {
          await updateSpacedRepetition(user.id, r.id, attempt.track_slug, r.isCorrect, env);
        }
        await awardXpAndStreak(user.id, passed ? 100 : 35, env);
      })());

      // Auto-issue cryptographically signed D1 certificate on passing exam (>=10 Qs)!
      if (passed && total >= 10) {
        issuedCert = await issueCertificateRecord(
          {
            userId: user.id,
            recipientName: user.full_name,
            credentialType: "exam",
            targetSlug: attempt.track_slug,
            credentialTitle: track?.title || attempt.track_slug,
            scorePct,
          },
          env
        );
      }
    }

    return json({
      ok: true,
      attemptId,
      track,
      totalQuestions: total,
      correctCount,
      scorePct,
      passThreshold,
      passed: Boolean(passed),
      domainBreakdown,
      issuedCert,
      review,
    });
  }

  if (path === "/api/exams/attempts" && method === "GET") {
    const user = await getSessionUser(request, env);
    if (!user) return json({ ok: true, attempts: [] });
    const res = await env.ACADEMY_DB.prepare(`
      SELECT a.*, t.title AS track_title, t.exam_code, t.vendor
      FROM exam_attempts a
      JOIN exam_tracks t ON t.slug = a.track_slug
      WHERE a.user_id = ? AND a.completed_at IS NOT NULL
      ORDER BY a.completed_at DESC LIMIT 30
    `).bind(user.id).all();
    return json({ ok: true, attempts: res.results || [] });
  }

  // 8. Cryptographic Verifiable Certificates
  const certMatch = path.match(/^\/api\/certificates\/([A-Za-z0-9-]+)$/);
  if (certMatch && method === "GET") {
    const certId = certMatch[1].toUpperCase();
    const cert = await env.ACADEMY_DB.prepare(`SELECT * FROM certificates WHERE cert_id = ?`).bind(certId).first();
    if (!cert) return err("Certificate ID not found in DeskSide Academy Registry.", 404);

    const payloadStr = `${cert.cert_id}|${cert.user_id}|${cert.credential_type}|${cert.target_slug}|${cert.score_pct ?? ""}|${cert.issued_at}`;
    const signatureVerified = await verifyCertificateSignature(payloadStr, cert.signature_hmac, env.CERT_SIGNING_SECRET);
    return json({
      ok: true,
      valid: signatureVerified,
      signatureVerified,
      certificate: {
        cert_id: cert.cert_id,
        recipient_name: cert.recipient_name,
        credential_type: cert.credential_type,
        target_slug: cert.target_slug,
        credential_title: cert.credential_title,
        score_pct: cert.score_pct,
        issued_at: cert.issued_at,
        signature_fingerprint: cert.signature_hmac.slice(0, 16).toUpperCase(),
        issuer: "DeskSide Academy · Giron Agency",
        instructor: "Matthew D. Giron, MBA",
      },
    });
  }

  if (path === "/api/certificates/issue" && method === "POST") {
    const user = await getSessionUser(request, env);
    if (!user) return err("Sign in to claim verifiable credentials.", 401);
    const body = await readJsonBody(request);
    const credentialType = ["course", "lab_mastery", "financial_modeling"].includes(body.credentialType) ? body.credentialType : "course";
    const targetSlug = String(body.targetSlug || "").trim();
    const credentialTitle = String(body.credentialTitle || targetSlug).trim().slice(0, 140);
    if (!targetSlug) return err("targetSlug is required.");

    // Verify genuine milestone completion in D1 before issuing!
    let eligible = false;
    let metric = 100;
    if (credentialType === "course") {
      const enr = await env.ACADEMY_DB.prepare(`SELECT progress_pct FROM enrollments WHERE user_id = ? AND course_slug = ?`).bind(user.id, targetSlug).first();
      const cnt = await env.ACADEMY_DB.prepare(`SELECT COUNT(*) AS c FROM lesson_progress WHERE user_id = ? AND course_slug = ? AND status = 'completed'`).bind(user.id, targetSlug).first();
      if ((enr?.progress_pct || 0) >= 25 || (cnt?.c || 0) >= 3) {
        eligible = true;
        metric = Math.max(enr?.progress_pct || 0, Math.min(100, (cnt?.c || 0) * 20));
      }
    } else if (credentialType === "lab_mastery") {
      const cnt = await env.ACADEMY_DB.prepare(`SELECT COUNT(DISTINCT lab_id) AS c FROM lab_submissions WHERE user_id = ? AND passed = 1`).bind(user.id).first();
      if ((cnt?.c || 0) >= 3) {
        eligible = true;
        metric = Math.min(100, Math.round(((cnt?.c || 0) / 12) * 100));
      }
    } else if (credentialType === "financial_modeling") {
      const cnt = await env.ACADEMY_DB.prepare(`SELECT COUNT(*) AS c FROM spreadsheet_submissions WHERE user_id = ? AND passed = 1`).bind(user.id).first();
      if ((cnt?.c || 0) >= 2) {
        eligible = true;
        metric = 100;
      }
    }

    if (!eligible) {
      return err("Complete at least 3 lessons, 3 coding labs, or 2 spreadsheet checkpoints in this track to unlock your cryptographically verified certificate.", 403);
    }

    const cert = await issueCertificateRecord(
      { userId: user.id, recipientName: user.full_name, credentialType, targetSlug, credentialTitle, scorePct: metric },
      env
    );
    return json({ ok: true, certificate: cert }, 201);
  }

  // 9. Enterprise B2B Team & Cohort Admin Portal
  if (path === "/api/org/overview" && method === "GET") {
    const user = await getSessionUser(request, env);
    if (!user) return err("Sign in to access Enterprise Team Administration.", 401);
    if (!user.org_id) return json({ ok: true, hasOrg: false, user });

    const [org, members, assignments] = await Promise.all([
      env.ACADEMY_DB.prepare(`SELECT * FROM organizations WHERE id = ?`).bind(user.org_id).first(),
      env.ACADEMY_DB.prepare(`
        SELECT u.id, u.email, u.full_name, u.job_title, u.role, u.xp, u.streak_days, u.last_active_date,
          (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = u.id) AS enrolled_courses,
          (SELECT COALESCE(AVG(e.progress_pct), 0) FROM enrollments e WHERE e.user_id = u.id) AS avg_course_pct,
          (SELECT COUNT(DISTINCT lab_id) FROM lab_submissions ls WHERE ls.user_id = u.id AND ls.passed = 1) AS labs_passed,
          (SELECT COUNT(*) FROM exam_attempts ea WHERE ea.user_id = u.id AND ea.completed_at IS NOT NULL) AS exams_taken,
          (SELECT COALESCE(MAX(ea.score_pct), 0) FROM exam_attempts ea WHERE ea.user_id = u.id AND ea.completed_at IS NOT NULL) AS top_exam_score,
          (SELECT COUNT(*) FROM certificates c WHERE c.user_id = u.id) AS certs_earned
        FROM users u
        WHERE u.org_id = ?
        ORDER BY u.xp DESC
      `).bind(user.org_id).all(),
      env.ACADEMY_DB.prepare(`SELECT * FROM org_assignments WHERE org_id = ? ORDER BY due_date ASC`).bind(user.org_id).all(),
    ]);

    return json({
      ok: true,
      hasOrg: true,
      canManage: user.role === "org_admin" || user.role === "instructor",
      organization: org,
      members: members.results || [],
      assignments: assignments.results || [],
    });
  }

  if (path === "/api/org/create" && method === "POST") {
    const user = await getSessionUser(request, env);
    if (!user) return err("Authentication required.", 401);
    const body = await readJsonBody(request);
    const name = String(body.name || "").trim().slice(0, 100);
    const seatLimit = Math.max(5, Math.min(10000, Number(body.seatLimit || 50)));
    const ssoDomain = String(body.ssoDomain || "").trim().toLowerCase().slice(0, 80);
    if (name.length < 2) return err("Organization name is required.");

    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)}-${randomHex(2)}`;
    const orgId = `org_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
    await env.ACADEMY_DB.prepare(`
      INSERT INTO organizations (id, name, slug, plan_tier, seat_limit, sso_domain)
      VALUES (?, ?, ?, 'enterprise', ?, ?)
    `).bind(orgId, name, slug, seatLimit, ssoDomain || null).run();

    await env.ACADEMY_DB.prepare(`UPDATE users SET org_id = ?, role = 'org_admin' WHERE id = ?`).bind(orgId, user.id).run();
    return json({ ok: true, organization: { id: orgId, name, slug, seat_limit: seatLimit, sso_domain: ssoDomain } }, 201);
  }

  if (path === "/api/org/members" && method === "POST") {
    const user = await getSessionUser(request, env);
    if (!user || !user.org_id || (user.role !== "org_admin" && user.role !== "instructor")) {
      return err("Enterprise Admin permissions required.", 403);
    }
    const body = await readJsonBody(request);
    const email = String(body.email || "").trim().toLowerCase();
    const fullName = String(body.fullName || "").trim().slice(0, 80);
    const jobTitle = String(body.jobTitle || "Enterprise Learner").trim().slice(0, 80);
    const role = body.role === "org_admin" ? "org_admin" : "learner";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || fullName.length < 2) {
      return err("Valid email and full name are required.");
    }

    const existing = await env.ACADEMY_DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(email).first();
    if (existing) {
      await env.ACADEMY_DB.prepare(`UPDATE users SET org_id = ?, job_title = ? WHERE id = ?`).bind(user.org_id, jobTitle, existing.id).run();
      return json({ ok: true, status: "linked_existing", email });
    }
    const uid = `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const tempPass = `DSA-${randomHex(4)}!`;
    const { hashHex, saltHex } = await hashPassword(tempPass);
    await env.ACADEMY_DB.prepare(`
      INSERT INTO users (id, email, password_hash, password_salt, full_name, job_title, role, org_id, xp, streak_days)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 100, 1)
    `).bind(uid, email, hashHex, saltHex, fullName, jobTitle, role, user.org_id).run();
    return json({ ok: true, status: "provisioned", userId: uid, email, tempPassword: tempPass }, 201);
  }

  if (path === "/api/org/assignments" && method === "POST") {
    const user = await getSessionUser(request, env);
    if (!user || !user.org_id || (user.role !== "org_admin" && user.role !== "instructor")) {
      return err("Enterprise Admin permissions required.", 403);
    }
    const body = await readJsonBody(request);
    const targetType = ["course", "exam_track", "lab_track", "workbook"].includes(body.targetType) ? body.targetType : "course";
    const targetId = String(body.targetId || "").trim().slice(0, 100);
    const title = String(body.title || targetId).trim().slice(0, 140);
    const dueDate = String(body.dueDate || "2027-03-31").slice(0, 20);
    if (!targetId) return err("targetId is required.");

    const aid = `asgn_${randomHex(5)}`;
    await env.ACADEMY_DB.prepare(`
      INSERT INTO org_assignments (id, org_id, assigned_by, target_type, target_id, title, due_date)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(aid, user.org_id, user.id, targetType, targetId, title, dueDate).run();
    return json({ ok: true, assignment: { id: aid, target_type: targetType, target_id: targetId, title, due_date: dueDate } }, 201);
  }

  if (path === "/api/org/export.csv" && method === "GET") {
    const user = await getSessionUser(request, env);
    if (!user || !user.org_id) return err("Enterprise organization membership required.", 403);
    const rows = await env.ACADEMY_DB.prepare(`
      SELECT u.full_name, u.email, u.job_title, u.role, u.xp, u.streak_days, u.last_active_date,
        (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = u.id) AS enrolled_courses,
        (SELECT ROUND(COALESCE(AVG(e.progress_pct), 0), 1) FROM enrollments e WHERE e.user_id = u.id) AS avg_course_pct,
        (SELECT COUNT(DISTINCT lab_id) FROM lab_submissions ls WHERE ls.user_id = u.id AND ls.passed = 1) AS labs_passed,
        (SELECT COALESCE(MAX(ea.score_pct), 0) FROM exam_attempts ea WHERE ea.user_id = u.id AND ea.completed_at IS NOT NULL) AS top_exam_score,
        (SELECT COUNT(*) FROM certificates c WHERE c.user_id = u.id) AS certs_earned
      FROM users u WHERE u.org_id = ? ORDER BY u.xp DESC
    `).bind(user.org_id).all();

    const header = ["Full Name", "Email", "Title", "Role", "XP", "Streak Days", "Enrolled Courses", "Avg Course %", "Labs Passed", "Top Exam %", "Verified Certs", "Last Active"];
    const lines = [header.join(",")];
    for (const r of rows.results || []) {
      lines.push([
        r.full_name, r.email, r.job_title, r.role, r.xp, r.streak_days,
        r.enrolled_courses, r.avg_course_pct, r.labs_passed, r.top_exam_score, r.certs_earned, r.last_active_date
      ].map(csvEscape).join(","));
    }
    return new Response(lines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="deskside-enterprise-compliance-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  // 10. Lead, Waitlist & B2B Quote Capture (D1 Persisted)
  if (path === "/api/leads" && method === "POST") {
    const body = await readJsonBody(request);
    const email = String(body.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("Please provide a valid email address.");
    const id = `lead_${Date.now()}_${randomHex(4)}`;
    await env.ACADEMY_DB.prepare(`
      INSERT INTO leads_waitlist (id, email, full_name, company, team_size, interest_track, source_page)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(
      id,
      email,
      String(body.fullName || body.name || "").slice(0, 100) || null,
      String(body.company || "").slice(0, 100) || null,
      String(body.teamSize || "").slice(0, 40) || null,
      String(body.track || body.interest || "General").slice(0, 100),
      String(body.source || "gironagency.com").slice(0, 100)
    ).run();
    return json({ ok: true, id, message: "Saved to DeskSide Academy priority roster." }, 201);
  }

  return err(`API route not found: ${method} ${path}`, 404);
}

async function updateSpacedRepetition(userId, questionId, trackSlug, isCorrect, env) {
  const prev = await env.ACADEMY_DB.prepare(
    `SELECT ease_factor, interval_days, repetitions FROM spaced_repetition WHERE user_id = ? AND question_id = ?`
  ).bind(userId, questionId).first();

  let ef = prev?.ease_factor ?? 2.5;
  let reps = prev?.repetitions ?? 0;
  let interval = prev?.interval_days ?? 1;

  if (isCorrect) {
    reps += 1;
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = 4;
    else interval = Math.min(60, Math.round(interval * ef));
    ef = Math.min(3.0, ef + 0.1);
  } else {
    reps = 0;
    interval = 0; // Due immediately for spaced-repetition reinforcement
    ef = Math.max(1.3, ef - 0.25);
  }

  const modifier = interval === 0 ? "+0 days" : `+${interval} days`;
  await env.ACADEMY_DB.prepare(`
    INSERT INTO spaced_repetition (user_id, question_id, track_slug, ease_factor, interval_days, repetitions, last_correct, next_review_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', ?))
    ON CONFLICT(user_id, question_id) DO UPDATE SET
      ease_factor = excluded.ease_factor,
      interval_days = excluded.interval_days,
      repetitions = excluded.repetitions,
      last_correct = excluded.last_correct,
      next_review_at = excluded.next_review_at
  `).bind(userId, questionId, trackSlug, ef, interval, reps, isCorrect ? 1 : 0, modifier).run();
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env, ctx);
      } catch (e) {
        console.error(JSON.stringify({ message: "api_unhandled_error", path: url.pathname, error: e?.message || String(e) }));
        return err("Internal server error while processing LMS request.", 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};
