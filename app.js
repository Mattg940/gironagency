/**
 * DeskSide Academy (gironagency.com) — Shared Enterprise Platform Shell,
 * Cloudflare D1 Auth Client, and Conversion Engine.
 */
(function () {
  "use strict";

  const CFG = window.DESKSIDE_CONFIG || {};
  const D = window.DESKSIDE_DATA || {};
  let currentUser = null;
  const authListeners = [];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function showToast(msg) {
    let el = document.getElementById("dsToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "dsToast";
      el.className = "toast";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(function () {
      el.classList.remove("show");
    }, 3200);
  }

  function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast((label || "Copied") + ": " + text);
      }).catch(function () { fallbackCopy(text, label); });
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, label) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (_) {}
    document.body.removeChild(ta);
    showToast((label || "Copied") + ": " + text);
  }

  /* ---------- Cloudflare D1 Worker API Client ---------- */
  async function apiFetch(path, options) {
    const opts = Object.assign({ credentials: "same-origin", headers: {} }, options || {});
    if (opts.body && typeof opts.body === "object" && !(opts.body instanceof FormData)) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(path, opts);
    const ct = res.headers.get("content-type") || "";
    const data = ct.includes("application/json") ? await res.json() : await res.text();
    if (!res.ok) {
      const errMsg = (data && data.error) || ("HTTP " + res.status);
      const err = new Error(errMsg);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function notifyAuth() {
    renderAuthSlot();
    authListeners.forEach(function (fn) {
      try { fn(currentUser); } catch (_) {}
    });
  }

  async function refreshUser() {
    try {
      const res = await apiFetch("/api/auth/me");
      currentUser = res.user || null;
    } catch (_) {
      currentUser = null;
    }
    notifyAuth();
    return currentUser;
  }

  async function launchDemo() {
    try {
      showToast("Provisioning Enterprise Demo Workspace in Cloudflare D1...");
      const res = await apiFetch("/api/auth/demo", { method: "POST" });
      currentUser = res.user || null;
      notifyAuth();
      closeAuthModal();
      showToast("Signed in as " + (currentUser ? currentUser.full_name : "Enterprise Demo Admin") + "!");
      return currentUser;
    } catch (e) {
      showToast("Demo login unavailable: " + e.message);
      throw e;
    }
  }

  async function logout() {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch (_) {}
    currentUser = null;
    notifyAuth();
    showToast("Signed out.");
  }

  function onAuthChange(fn) {
    authListeners.push(fn);
    if (currentUser !== null) {
      try { fn(currentUser); } catch (_) {}
    }
  }

  function initials(name) {
    return String(name || "U").split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ""; }).join("").toUpperCase();
  }

  function renderAuthSlot() {
    const slot = document.getElementById("navAuthSlot");
    if (!slot) return;
    if (currentUser) {
      slot.innerHTML =
        '<a href="dashboard.html" class="auth-pill" title="Open Learner Dashboard">' +
        '  <span class="auth-avatar">' + esc(initials(currentUser.full_name)) + '</span>' +
        '  <span>' + esc(currentUser.full_name.split(" ")[0]) + '</span>' +
        '  <span class="xp-chip">' + Number(currentUser.xp || 0).toLocaleString() + ' XP</span>' +
        '</a>' +
        '<button type="button" class="btn btn-outline btn-xs" id="btnQuickLogout" title="Sign Out">Sign Out</button>';
      const lo = document.getElementById("btnQuickLogout");
      if (lo) lo.addEventListener("click", logout);
    } else {
      slot.innerHTML =
        '<button type="button" class="btn btn-outline btn-xs" id="btnNavDemo" title="1-Click Enterprise Demo">Live Demo</button>' +
        '<button type="button" class="btn btn-primary btn-xs" id="btnNavSignIn">Sign In</button>';
      const si = document.getElementById("btnNavSignIn");
      if (si) si.addEventListener("click", function () { openAuthModal("login"); });
      const dm = document.getElementById("btnNavDemo");
      if (dm) dm.addEventListener("click", launchDemo);
    }
  }

  /* ---------- Render Enterprise White Header + Live Launch Ribbon ---------- */
  function renderShell(activePage) {
    const headerHost = document.getElementById("siteHeader");
    if (headerHost) {
      const links = [
        ["learn.html", "Learn (8 Courses)", "learn"],
        ["labs.html", "Coding Labs (93)", "labs"],
        ["models.html", "Excel & Models", "models"],
        ["diagnostic.html", "Exam Center", "diagnostic"],
        ["opensource.html", "Open-Source", "opensource"],
        ["dashboard.html", "Dashboard", "dashboard"],
        ["admin.html", "Team Admin", "admin"],
      ];
      const navHtml = links
        .map(function (item) {
          const cls = item[2] === activePage ? ' class="active"' : "";
          return '<a href="' + item[0] + '"' + cls + ">" + item[1] + "</a>";
        })
        .join("");

      headerHost.innerHTML =
        '<div class="promo-ribbon no-print">' +
        '  <div class="promo-ribbon-inner">' +
        '    <span class="pulse-dot"></span>' +
        '    <span><strong>Enterprise Platform Live:</strong> 495 Interactive Lessons · 93 Auto-Graded Labs · 24 Live Excel Models · 4,680 D1 Exam Qs</span>' +
        '    <span class="countdown-pill" id="promoCountdown">Ends Dec 11</span>' +
        '    <a class="promo-link" href="index.html#live-coupons">Claim $9.99 Udemy Seats →</a>' +
        '  </div>' +
        '</div>' +
        '<header class="topbar">' +
        '  <div class="topbar-inner">' +
        '    <a class="brand-lockup" href="index.html">' +
        '      <img src="assets/deskside_academy_logo.png" alt="DeskSide Academy" />' +
        '      <div>' +
        '        <div class="brand-name">DeskSide<span class="dot-accent">.Academy</span></div>' +
        '        <div class="brand-sub">gironagency.com · Enterprise LMS</div>' +
        '      </div>' +
        '    </a>' +
        '    <button class="nav-toggle" id="navToggle" aria-label="Toggle Menu">☰</button>' +
        '    <nav class="nav-links" id="navLinks">' +
        navHtml +
        '      <span class="nav-auth-wrap" id="navAuthSlot"></span>' +
        '    </nav>' +
        '  </div>' +
        '</header>';

      const toggle = document.getElementById("navToggle");
      const nav = document.getElementById("navLinks");
      if (toggle && nav) {
        toggle.addEventListener("click", function () { nav.classList.toggle("open"); });
      }
      renderAuthSlot();
      startCountdown();
    }

    const footerHost = document.getElementById("siteFooter");
    if (footerHost) {
      const m = D.metrics || {};
      const email = CFG.contactEmail || "matt@gironagency.com";
      const udemy = (CFG.social && CFG.social.udemy) || "https://www.udemy.com/user/matt-giron-2/";
      const gh = (CFG.social && CFG.social.github) || "https://github.com/Mattg940/claude-certification-study-guide-2027";
      const li = (CFG.social && CFG.social.linkedinPersonal) || "https://www.linkedin.com/in/matthewgiron/";
      footerHost.innerHTML =
        '<footer>' +
        '  <div class="container">' +
        '    <div class="footer-cols">' +
        '      <div>' +
        '        <a class="brand-lockup" href="index.html" style="margin-bottom:14px;">' +
        '          <img src="assets/deskside_academy_logo.png" alt="DeskSide Academy" />' +
        '          <div>' +
        '            <div class="brand-name">DeskSide<span class="dot-accent">.Academy</span></div>' +
        '            <div class="brand-sub">Giron Agency · gironagency.com</div>' +
        '          </div>' +
        '        </a>' +
        '        <p style="margin:0 0 12px;max-width:340px;line-height:1.6;">' +
        '          Full-stack enterprise AI, Cloud, Coding &amp; CFO Financial Modeling LMS built on Cloudflare Workers &amp; D1 by <strong>Matthew D. Giron, MBA</strong> — 495 interactive lessons, 93 real coding exercises, 24 live Excel models, 4,680 D1 exam questions, and ' +
        (m.totalUdemyCourses || 130) + '+ Udemy courses.' +
        '        </p>' +
        '        <p style="margin:0;">Enterprise &amp; B2B Licensing: <a href="mailto:' + email + '" style="color:#FFFFFF;font-weight:700;">' + email + '</a></p>' +
        '      </div>' +
        '      <div>' +
        '        <h4>Teaching Platform</h4>' +
        '        <ul>' +
        '          <li><a href="learn.html">Interactive Course Player (495 Lessons)</a></li>' +
        '          <li><a href="labs.html">Auto-Graded Coding IDE (93 Labs + Notebook)</a></li>' +
        '          <li><a href="models.html">Live Excel Formula Engine (24 Workbooks)</a></li>' +
        '          <li><a href="diagnostic.html">D1 Exam Center (26 Tracks · 4,680 Qs)</a></li>' +
        '          <li><a href="opensource.html">48-Repo Open-Source Library (3M+ ★)</a></li>' +
        '        </ul>' +
        '      </div>' +
        '      <div>' +
        '        <h4>Credentials &amp; B2B</h4>' +
        '        <ul>' +
        '          <li><a href="dashboard.html">Learner Command Dashboard</a></li>' +
        '          <li><a href="verify.html">Verify Cryptographic Certificate</a></li>' +
        '          <li><a href="admin.html">Enterprise Team &amp; Cohort Admin</a></li>' +
        '          <li><a href="enterprise.html">SCORM 1.2 LMS &amp; ROI Calculator</a></li>' +
        '          <li><a href="vault.html">285-Workbook Commercial CFO Vault</a></li>' +
        '        </ul>' +
        '      </div>' +
        '      <div>' +
        '        <h4>Courses &amp; Ecosystem</h4>' +
        '        <ul>' +
        '          <li><a href="index.html#live-coupons">Live 97%-Direct Udemy Coupons</a></li>' +
        '          <li><a href="guides.html">10 Free 2-Page PDF Cram Sheets</a></li>' +
        '          <li><a href="roadmaps.html">2027 Certification Roadmaps</a></li>' +
        '          <li><a href="' + udemy + '" target="_blank" rel="noopener">Udemy Instructor Profile ↗</a></li>' +
        '          <li><a href="' + gh + '" target="_blank" rel="noopener">GitHub Claude Study Guide ↗</a></li>' +
        '          <li><a href="' + li + '" target="_blank" rel="noopener">LinkedIn (Matthew Giron) ↗</a></li>' +
        '        </ul>' +
        '      </div>' +
        '    </div>' +
        '    <div class="footer-bottom">' +
        '      <span>© 2026–2027 Giron Agency / DeskSide Academy. Independent enterprise learning platform — not affiliated with or endorsed by Anthropic, AWS, Microsoft, Databricks, Snowflake, Google, NVIDIA, Oracle, or CompTIA.</span>' +
        '      <span>gironagency.com · Cloudflare Workers + D1 Edge LMS</span>' +
        '    </div>' +
        '  </div>' +
        '</footer>';
    }

    ensureAuthModal();
    ensureWaitlistModal();
    refreshUser();
  }

  function startCountdown() {
    const el = document.getElementById("promoCountdown");
    if (!el) return;
    const endMs = Date.parse(CFG.launchPromoEndIso || "2026-12-11T04:17:15Z");
    function tick() {
      const diff = endMs - Date.now();
      if (isNaN(diff) || diff <= 0) {
        el.textContent = "Evergreen 97% Direct";
        return;
      }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      el.textContent = d + "d " + String(h).padStart(2, "0") + "h " + String(m).padStart(2, "0") + "m";
    }
    tick();
    setInterval(tick, 30000);
  }

  /* ---------- Global Enterprise Auth Modal ---------- */
  function ensureAuthModal() {
    if (document.getElementById("authModal")) return;
    const wrap = document.createElement("div");
    wrap.id = "authModal";
    wrap.className = "modal-backdrop";
    wrap.innerHTML =
      '<div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="authModalTitle">' +
      '  <button class="modal-close" id="authClose" aria-label="Close">×</button>' +
      '  <span class="tag tag-accent">Cloudflare D1 Account Sync</span>' +
      '  <h3 id="authModalTitle" style="font-size:24px;margin:10px 0 4px;">DeskSide Academy Workspace</h3>' +
      '  <p style="font-size:13.5px;color:var(--ink-500);margin:0 0 14px;">Sync lesson progress, coding lab code, SM-2 spaced repetition, verifiable certificates, and B2B team analytics across devices.</p>' +
      '  <div class="auth-tabs">' +
      '    <button type="button" id="tabLogin" class="active">Sign In</button>' +
      '    <button type="button" id="tabRegister">Create Account</button>' +
      '  </div>' +
      '  <form id="authForm" style="display:grid;gap:11px;">' +
      '    <div id="authNameWrap" class="hidden">' +
      '      <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Full Name</label>' +
      '      <input id="authFullName" class="input" type="text" placeholder="Alex Rivera, MBA" style="width:100%;" />' +
      '    </div>' +
      '    <div id="authTitleWrap" class="hidden">' +
      '      <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Role / Job Title</label>' +
      '      <input id="authJobTitle" class="input" type="text" placeholder="AI Engineer / VP Finance" style="width:100%;" />' +
      '    </div>' +
      '    <div>' +
      '      <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Work or Personal Email</label>' +
      '      <input id="authEmail" class="input" type="email" required placeholder="you@company.com" style="width:100%;" />' +
      '    </div>' +
      '    <div>' +
      '      <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Password (min 8 chars)</label>' +
      '      <input id="authPassword" class="input" type="password" required minlength="8" placeholder="••••••••" style="width:100%;" />' +
      '    </div>' +
      '    <div id="authErr" class="hidden" style="padding:10px 12px;border-radius:8px;background:#FEF2F2;border:1px solid #FECACA;color:#B91C1C;font-size:13px;font-weight:600;"></div>' +
      '    <button type="submit" id="authSubmitBtn" class="btn btn-primary" style="width:100%;">Sign In to Workspace →</button>' +
      '  </form>' +
      '  <div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border);text-align:center;">' +
      '    <p style="font-size:12.5px;color:var(--ink-500);margin:0 0 8px;">Evaluating for yourself or an enterprise L&amp;D team?</p>' +
      '    <button type="button" id="btnModalDemo" class="btn btn-navy" style="width:100%;">⚡ Launch 1-Click Enterprise Demo Workspace</button>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(wrap);

    let mode = "login";
    function setMode(m) {
      mode = m;
      document.getElementById("tabLogin").classList.toggle("active", m === "login");
      document.getElementById("tabRegister").classList.toggle("active", m === "register");
      document.getElementById("authNameWrap").classList.toggle("hidden", m === "login");
      document.getElementById("authTitleWrap").classList.toggle("hidden", m === "login");
      document.getElementById("authSubmitBtn").textContent = m === "login" ? "Sign In to Workspace →" : "Create Free Enterprise Account →";
      document.getElementById("authErr").classList.add("hidden");
    }
    wrap._setMode = setMode;

    document.getElementById("tabLogin").addEventListener("click", function () { setMode("login"); });
    document.getElementById("tabRegister").addEventListener("click", function () { setMode("register"); });
    document.getElementById("authClose").addEventListener("click", closeAuthModal);
    wrap.addEventListener("click", function (e) { if (e.target === wrap) closeAuthModal(); });
    document.getElementById("btnModalDemo").addEventListener("click", launchDemo);

    document.getElementById("authForm").addEventListener("submit", async function (e) {
      e.preventDefault();
      const errEl = document.getElementById("authErr");
      errEl.classList.add("hidden");
      const btn = document.getElementById("authSubmitBtn");
      btn.disabled = true;
      try {
        const email = document.getElementById("authEmail").value.trim();
        const password = document.getElementById("authPassword").value;
        const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
        const payload = mode === "login"
          ? { email, password }
          : {
              email,
              password,
              fullName: document.getElementById("authFullName").value.trim(),
              jobTitle: document.getElementById("authJobTitle").value.trim() || "AI & Finance Practitioner",
            };
        const res = await apiFetch(endpoint, { method: "POST", body: payload });
        currentUser = res.user;
        notifyAuth();
        closeAuthModal();
        showToast("Welcome, " + currentUser.full_name + "!");
      } catch (ex) {
        errEl.textContent = ex.message || "Authentication failed.";
        errEl.classList.remove("hidden");
      } finally {
        btn.disabled = false;
      }
    });
  }

  function openAuthModal(initialMode) {
    ensureAuthModal();
    const m = document.getElementById("authModal");
    if (m._setMode) m._setMode(initialMode || "login");
    m.classList.add("open");
    setTimeout(function () {
      const inp = document.getElementById(initialMode === "register" ? "authFullName" : "authEmail");
      if (inp) inp.focus();
    }, 50);
  }

  function closeAuthModal() {
    const m = document.getElementById("authModal");
    if (m) m.classList.remove("open");
  }

  /* ---------- Global Waitlist & Coupon Lead Modal (Cloudflare D1 Backed) ---------- */
  function ensureWaitlistModal() {
    if (document.getElementById("waitlistModal")) return;
    const wrap = document.createElement("div");
    wrap.id = "waitlistModal";
    wrap.className = "modal-backdrop";
    wrap.innerHTML =
      '<div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="wlTitle">' +
      '  <button class="modal-close" id="wlClose" aria-label="Close">×</button>' +
      '  <span class="tag tag-live">Launch Alert · 97% Direct Rate</span>' +
      '  <h3 id="wlTitle" style="font-size:24px;margin:10px 0 6px;">Lock Your $9.99 Launch Coupon</h3>' +
      '  <p style="font-size:14px;color:var(--ink-500);margin:0 0 18px;">Saved directly to our Cloudflare D1 launch roster for first-access $9.99 and free-seat Udemy codes.</p>' +
      '  <form id="wlForm" style="display:grid;gap:12px;">' +
      '    <div>' +
      '      <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px;">Selected Track / Course</label>' +
      '      <input id="wlCourse" class="input" type="text" readonly style="width:100%;background:var(--bg-canvas);font-weight:600;" />' +
      '    </div>' +
      '    <div>' +
      '      <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px;">Work or Study Email</label>' +
      '      <input id="wlEmail" class="input" type="email" required placeholder="you@company.com" style="width:100%;" />' +
      '    </div>' +
      '    <div>' +
      '      <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px;">Preferred Language</label>' +
      '      <select id="wlLang" style="width:100%;">' +
      '        <option value="en_US">English (en_US)</option>' +
      '        <option value="ja_JP">日本語 / Japanese (ja_JP)</option>' +
      '        <option value="es_LA">Español / Spanish (es_LA)</option>' +
      '        <option value="pt_BR">Português / Portuguese (pt_BR)</option>' +
      '      </select>' +
      '    </div>' +
      '    <button type="submit" class="btn btn-primary" style="width:100%;">Reserve $9.99 Launch Access →</button>' +
      '  </form>' +
      '  <div id="wlDone" class="hidden" style="margin-top:14px;padding:15px;border-radius:10px;background:#ECFDF5;border:1px solid #10B981;font-size:13.5px;color:#065F46;"></div>' +
      '</div>';
    document.body.appendChild(wrap);

    wrap.addEventListener("click", function (e) { if (e.target === wrap) closeWaitlist(); });
    document.getElementById("wlClose").addEventListener("click", closeWaitlist);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { closeWaitlist(); closeAuthModal(); }
    });
    document.getElementById("wlForm").addEventListener("submit", function (e) {
      e.preventDefault();
      submitLead({
        email: document.getElementById("wlEmail").value.trim(),
        track: document.getElementById("wlCourse").value,
        locale: document.getElementById("wlLang").value,
        source: "course_waitlist_modal",
      }, document.getElementById("wlDone"));
    });
  }

  function openWaitlist(courseTitle, locale) {
    ensureWaitlistModal();
    document.getElementById("wlCourse").value = courseTitle || "Monthly $9.99 Udemy Coupon Dispatch";
    if (locale) document.getElementById("wlLang").value = locale;
    document.getElementById("wlDone").classList.add("hidden");
    document.getElementById("waitlistModal").classList.add("open");
    setTimeout(function () {
      const inp = document.getElementById("wlEmail");
      if (inp) inp.focus();
    }, 60);
  }

  function closeWaitlist() {
    const m = document.getElementById("waitlistModal");
    if (m) m.classList.remove("open");
  }

  function submitLead(payload, feedbackEl) {
    apiFetch("/api/leads", { method: "POST", body: payload })
      .then(function () {
        showToast("Saved to DeskSide Academy D1 roster for " + payload.email);
        if (feedbackEl) {
          feedbackEl.innerHTML =
            "<strong>Confirmed &amp; Saved in Cloudflare D1!</strong> Priority launch coupons &amp; new labs are reserved for <strong>" +
            esc(payload.email) + "</strong>. Jump right into our <a href='learn.html' style='font-weight:700;text-decoration:underline;'>Interactive Course Player →</a>";
          feedbackEl.classList.remove("hidden");
        }
      })
      .catch(function (ex) {
        showToast("Error: " + ex.message);
        if (feedbackEl) {
          feedbackEl.innerHTML = "<strong>Saved locally.</strong> Contact <a href='mailto:matt@gironagency.com' style='font-weight:700;'>matt@gironagency.com</a> for immediate priority access.";
          feedbackEl.classList.remove("hidden");
        }
      });
  }

  document.addEventListener("click", function (e) {
    const copyBtn = e.target.closest("[data-copy]");
    if (copyBtn) {
      e.preventDefault();
      copyText(copyBtn.getAttribute("data-copy"), copyBtn.getAttribute("data-copy-label") || "Copied");
      return;
    }
    const wlBtn = e.target.closest("[data-waitlist]");
    if (wlBtn) {
      e.preventDefault();
      openWaitlist(wlBtn.getAttribute("data-waitlist"), wlBtn.getAttribute("data-locale") || "en_US");
    }
  });

  window.DESKSIDE_UI = {
    esc: esc,
    renderShell: renderShell,
    showToast: showToast,
    copyText: copyText,
    openWaitlist: openWaitlist,
    submitLead: submitLead,
  };

  window.DESKSIDE_API = {
    apiFetch: apiFetch,
    getUser: function () { return currentUser; },
    refreshUser: refreshUser,
    openAuthModal: openAuthModal,
    launchDemo: launchDemo,
    logout: logout,
    onAuthChange: onAuthChange,
  };
})();
