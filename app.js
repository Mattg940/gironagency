/**
 * DeskSide Academy — Executive Platform Shell, SVG Icon Set & Account Sync
 */
(function () {
  "use strict";

  let currentUser = null;
  let authResolved = false;
  const authListeners = [];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* Crisp Monochrome SVG Icons (Zero OS Emojis) */
  const ICONS = {
    arrowRight: '<svg class="ic ic-sm" width="14" height="14" viewBox="0 0 24 24"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
    book: '<svg class="ic" width="16" height="16" viewBox="0 0 24 24"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>',
    code: '<svg class="ic" width="16" height="16" viewBox="0 0 24 24"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
    grid: '<svg class="ic" width="16" height="16" viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/></svg>',
    award: '<svg class="ic" width="16" height="16" viewBox="0 0 24 24"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>',
    building: '<svg class="ic" width="16" height="16" viewBox="0 0 24 24"><rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/></svg>',
    user: '<svg class="ic ic-sm" width="14" height="14" viewBox="0 0 24 24"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    logout: '<svg class="ic ic-sm" width="14" height="14" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg>',
    menu: '<svg class="ic" width="16" height="16" viewBox="0 0 24 24"><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/></svg>',
    x: '<svg class="ic ic-sm" width="14" height="14" viewBox="0 0 24 24"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    check: '<svg class="ic ic-sm" width="14" height="14" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>',
    play: '<svg class="ic ic-sm" width="14" height="14" viewBox="0 0 24 24"><polygon points="6 3 20 12 6 21 6 3"/></svg>',
    download: '<svg class="ic ic-sm" width="14" height="14" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>',
    volume: '<svg class="ic ic-sm" width="14" height="14" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>',
    note: '<svg class="ic ic-sm" width="14" height="14" viewBox="0 0 24 24"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/></svg>',
    shield: '<svg class="ic" width="16" height="16" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    chart: '<svg class="ic" width="16" height="16" viewBox="0 0 24 24"><line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/></svg>',
    terminal: '<svg class="ic ic-sm" width="14" height="14" viewBox="0 0 24 24"><polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/></svg>',
  };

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
    el._t = setTimeout(function () { el.classList.remove("show"); }, 3000);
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

  /* ---------- Platform API Client ---------- */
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
      const err = new Error((data && data.error) || ("Request failed (" + res.status + ")"));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function notifyAuth() {
    renderAuthSlot();
    authListeners.forEach(function (fn) { try { fn(currentUser); } catch (_) {} });
  }

  async function refreshUser() {
    try {
      const res = await apiFetch("/api/auth/me");
      currentUser = res.user || null;
    } catch (_) {
      currentUser = null;
    }
    authResolved = true;
    notifyAuth();
    return currentUser;
  }

  async function launchDemo() {
    try {
      const res = await apiFetch("/api/auth/demo", { method: "POST" });
      currentUser = res.user || null;
      notifyAuth();
      closeAuthModal();
      showToast("Signed in to interactive workspace (" + (currentUser ? currentUser.full_name : "Guest") + ")");
      return currentUser;
    } catch (e) {
      showToast(e.message);
      throw e;
    }
  }

  async function logout() {
    try { await apiFetch("/api/auth/logout", { method: "POST" }); } catch (_) {}
    currentUser = null;
    notifyAuth();
    showToast("Signed out.");
  }

  function onAuthChange(fn) {
    authListeners.push(fn);
    if (authResolved || currentUser !== null) { try { fn(currentUser); } catch (_) {} }
  }

  function initials(name) {
    return String(name || "U").split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ""; }).join("").toUpperCase();
  }

  function renderAuthSlot() {
    const slot = document.getElementById("navAuthSlot");
    if (!slot) return;
    if (currentUser) {
      slot.innerHTML =
        '<div class="acct-wrap">' +
        '  <button type="button" class="acct-trigger" id="acctTrigger">' +
        '    <span class="acct-avatar">' + esc(initials(currentUser.full_name)) + '</span>' +
        '    <span>' + esc(currentUser.full_name.split(" ")[0]) + '</span>' +
        '  </button>' +
        '  <div class="acct-menu" id="acctMenu">' +
        '    <div class="acct-menu-hdr">' +
        '      <div style="font-weight:700;font-size:13.5px;color:var(--ink-950);">' + esc(currentUser.full_name) + '</div>' +
        '      <div style="font-size:12px;color:var(--ink-500);">' + Number(currentUser.xp || 0).toLocaleString() + ' XP · ' + (currentUser.streak_days || 1) + '-day streak</div>' +
        '    </div>' +
        '    <a href="/dashboard.html">' + ICONS.user + ' My Learning</a>' +
        '    <a href="/admin.html">' + ICONS.building + ' Team Portal</a>' +
        '    <a href="/verify.html">' + ICONS.award + ' Verify Credential</a>' +
        '    <button type="button" id="btnMenuLogout">' + ICONS.logout + ' Sign Out</button>' +
        '  </div>' +
        '</div>';
      const trig = document.getElementById("acctTrigger");
      const menu = document.getElementById("acctMenu");
      trig.addEventListener("click", function (e) { e.stopPropagation(); menu.classList.toggle("open"); });
      document.addEventListener("click", function () { menu.classList.remove("open"); });
      document.getElementById("btnMenuLogout").addEventListener("click", logout);
    } else {
      slot.innerHTML = '<button type="button" class="btn-nav-login" id="btnNavLogin">Log In</button>';
      document.getElementById("btnNavLogin").addEventListener("click", function () { openAuthModal("login"); });
    }
  }

  /* ---------- Clean 5-Item Executive Header & Minimalist Footer ---------- */
  function renderShell(activePage) {
    const headerHost = document.getElementById("siteHeader");
    if (headerHost) {
      const links = [
        ["/learn.html", "Courses", "learn"],
        ["/labs.html", "Coding Labs", "labs"],
        ["/models.html", "Financial Models", "models"],
        ["/diagnostic.html", "Certifications", "diagnostic"],
        ["/enterprise.html", "For Business", "enterprise"],
      ];
      const navHtml = links.map(function (it) {
        return '<a href="' + it[0] + '"' + (it[2] === activePage ? ' class="active"' : "") + ">" + it[1] + "</a>";
      }).join("");

      const dismissed = sessionStorage.getItem("dsa_announce_off") === "1";
      headerHost.innerHTML =
        (dismissed ? "" :
          '<div class="announce-bar no-print" id="announceBar">' +
          '  <div class="announce-inner">' +
          '    <span>New: <a href="/diagnostic.html">72 Interactive Practice Exam Tracks</a>, <a href="/labs.html">143 Coding Labs</a> &amp; <a href="/models.html">48 Live Financial Models</a> now available</span>' +
          '    <button type="button" class="announce-close" id="announceClose" aria-label="Dismiss">' + ICONS.x + '</button>' +
          '  </div>' +
          '</div>') +
        '<header class="topbar">' +
        '  <div class="topbar-inner">' +
        '    <a class="brand-lockup" href="/">' +
        '      <img src="/assets/deskside_academy_logo.png" alt="DeskSide Academy" width="28" height="28" />' +
        '      <span class="brand-wordmark">DeskSide<span>.</span>Academy</span>' +
        '    </a>' +
        '    <nav class="nav-center" id="navLinks" aria-label="Primary">' + navHtml + '</nav>' +
        '    <div class="nav-right">' +
        '      <div id="navAuthSlot"></div>' +
        '      <button type="button" class="nav-toggle" id="navToggle" aria-label="Menu">' + ICONS.menu + '</button>' +
        '    </div>' +
        '  </div>' +
        '</header>';

      const closeAnn = document.getElementById("announceClose");
      if (closeAnn) {
        closeAnn.addEventListener("click", function () {
          sessionStorage.setItem("dsa_announce_off", "1");
          document.getElementById("announceBar").remove();
        });
      }
      const toggle = document.getElementById("navToggle");
      const nav = document.getElementById("navLinks");
      if (toggle && nav) toggle.addEventListener("click", function () { nav.classList.toggle("open"); });
      renderAuthSlot();
    }

    const footerHost = document.getElementById("siteFooter");
    if (footerHost) {
      footerHost.innerHTML =
        '<footer>' +
        '  <div class="container">' +
        '    <div class="footer-grid">' +
        '      <div>' +
        '        <a class="brand-lockup" href="/" style="margin-bottom:14px;">' +
        '          <img src="/assets/deskside_academy_logo.png" alt="DeskSide Academy" width="28" height="28" loading="lazy" />' +
        '          <span class="brand-wordmark">DeskSide<span>.</span>Academy</span>' +
        '        </a>' +
        '        <p style="margin:0 0 14px;max-width:300px;line-height:1.6;">' +
        '          Practical AI engineering, cloud architecture, and institutional financial modeling — taught hands-on by Matthew D. Giron, MBA.' +
        '        </p>' +
        '        <p style="margin:0;"><a href="mailto:matt@gironagency.com" style="color:#FFFFFF;font-weight:600;">matt@gironagency.com</a></p>' +
        '      </div>' +
        '      <div>' +
        '        <div class="footer-heading">Learn</div>' +
        '        <ul>' +
        '          <li><a href="/learn.html">Interactive Courses</a></li>' +
        '          <li><a href="/labs.html">Coding Labs &amp; Notebooks</a></li>' +
        '          <li><a href="/models.html">Financial Models</a></li>' +
        '          <li><a href="/diagnostic.html">Certification Practice</a></li>' +
        '          <li><a href="/guides.html">Reference Guides</a></li>' +
        '        </ul>' +
        '      </div>' +
        '      <div>' +
        '        <div class="footer-heading">Enterprise</div>' +
        '        <ul>' +
        '          <li><a href="/enterprise.html">DeskSide for Business</a></li>' +
        '          <li><a href="/admin.html">Team Administration</a></li>' +
        '          <li><a href="/vault.html">Institutional Workbook Suite</a></li>' +
        '          <li><a href="/verify.html">Verify a Certificate</a></li>' +
        '          <li><a href="/roadmaps.html">Career Learning Paths</a></li>' +
        '        </ul>' +
        '      </div>' +
        '      <div>' +
        '        <div class="footer-heading">Company &amp; Policies</div>' +
        '        <ul>' +
        '          <li><a href="/about.html">About Matthew Giron</a></li>' +
        '          <li><a href="/contact.html">Contact &amp; Support</a></li>' +
        '          <li><a href="/privacy.html">Privacy Policy</a></li>' +
        '          <li><a href="/terms.html">Terms of Service</a></li>' +
        '          <li><a href="/refund.html">Refund Policy</a></li>' +
        '        </ul>' +
        '      </div>' +
        '    </div>' +
        '    <div class="footer-bottom">' +
        '      <span>© 2026–2027 DeskSide Academy · Giron Agency. Independent education provider. All third-party certification trademarks belong to their respective owners.</span>' +
        '      <div class="footer-legal-links"><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/refund.html">Refunds</a><a href="/contact.html">Contact</a><span>Dallas, TX</span></div>' +
        '    </div>' +
        '  </div>' +
        '</footer>';
    }

    ensureAuthModal();
    ensureWaitlistModal();
    refreshUser();
  }

  /* ---------- Minimalist Sign In / Create Account Modal ---------- */
  function ensureAuthModal() {
    if (document.getElementById("authModal")) return;
    const wrap = document.createElement("div");
    wrap.id = "authModal";
    wrap.className = "modal-backdrop";
    wrap.innerHTML =
      '<div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="authModalTitle">' +
      '  <button class="modal-close" id="authClose" aria-label="Close">×</button>' +
      '  <h3 id="authModalTitle" style="font-size:26px;margin:0 0 6px;">Sign in to DeskSide Academy</h3>' +
      '  <p style="font-size:13.5px;color:var(--ink-500);margin:0 0 18px;">Save course progress, lab solutions, exam history, and earned credentials across devices.</p>' +
      '  <div class="auth-tabs">' +
      '    <button type="button" id="tabLogin" class="active">Log In</button>' +
      '    <button type="button" id="tabRegister">Create Account</button>' +
      '  </div>' +
      '  <form id="authForm" style="display:grid;gap:12px;">' +
      '    <div id="authNameWrap" class="hidden">' +
      '      <label style="display:block;font-size:12.5px;font-weight:600;margin-bottom:4px;">Full Name</label>' +
      '      <input id="authFullName" class="input" type="text" placeholder="Alex Rivera" style="width:100%;" />' +
      '    </div>' +
      '    <div id="authTitleWrap" class="hidden">' +
      '      <label style="display:block;font-size:12.5px;font-weight:600;margin-bottom:4px;">Role</label>' +
      '      <input id="authJobTitle" class="input" type="text" placeholder="Software Engineer / Financial Analyst" style="width:100%;" />' +
      '    </div>' +
      '    <div>' +
      '      <label style="display:block;font-size:12.5px;font-weight:600;margin-bottom:4px;">Email</label>' +
      '      <input id="authEmail" class="input" type="email" required placeholder="you@company.com" style="width:100%;" />' +
      '    </div>' +
      '    <div>' +
      '      <label style="display:block;font-size:12.5px;font-weight:600;margin-bottom:4px;">Password</label>' +
      '      <input id="authPassword" class="input" type="password" required minlength="8" placeholder="Minimum 8 characters" style="width:100%;" />' +
      '    </div>' +
      '    <div id="authErr" class="hidden" style="padding:10px 12px;border-radius:7px;background:var(--primary-soft);border:1px solid #FECDD3;color:var(--primary-hover);font-size:13px;font-weight:500;"></div>' +
      '    <button type="submit" id="authSubmitBtn" class="btn btn-primary" style="width:100%;">Continue</button>' +
      '  </form>' +
      '  <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border);text-align:center;">' +
      '    <button type="button" id="btnModalDemo" class="btn-text-link" style="font-size:13px;color:var(--ink-500);padding:4px;">Preview interactive enterprise account →</button>' +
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
      document.getElementById("authSubmitBtn").textContent = m === "login" ? "Log In" : "Create Free Account";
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
        const res = await apiFetch(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
          method: "POST",
          body: mode === "login" ? { email, password } : {
            email, password,
            fullName: document.getElementById("authFullName").value.trim(),
            jobTitle: document.getElementById("authJobTitle").value.trim() || "Practitioner",
          },
        });
        currentUser = res.user;
        notifyAuth();
        closeAuthModal();
        showToast("Welcome, " + currentUser.full_name);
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

  /* ---------- Clean Program Notification / Enterprise Inquiry Modal ---------- */
  function ensureWaitlistModal() {
    if (document.getElementById("waitlistModal")) return;
    const wrap = document.createElement("div");
    wrap.id = "waitlistModal";
    wrap.className = "modal-backdrop";
    wrap.innerHTML =
      '<div class="modal-panel" role="dialog" aria-modal="true">' +
      '  <button class="modal-close" id="wlClose" aria-label="Close">×</button>' +
      '  <h3 style="font-size:24px;margin:0 0 6px;">Request Program Access</h3>' +
      '  <p style="font-size:13.5px;color:var(--ink-500);margin:0 0 16px;">Receive syllabus updates, study guides, and enrollment invitations directly from DeskSide Academy.</p>' +
      '  <form id="wlForm" style="display:grid;gap:12px;">' +
      '    <div><label style="display:block;font-size:12.5px;font-weight:600;margin-bottom:4px;">Program</label><input id="wlCourse" class="input" type="text" readonly style="width:100%;background:var(--bg-subtle);" /></div>' +
      '    <div><label style="display:block;font-size:12.5px;font-weight:600;margin-bottom:4px;">Work Email</label><input id="wlEmail" class="input" type="email" required placeholder="you@company.com" style="width:100%;" /></div>' +
      '    <button type="submit" class="btn btn-primary" style="width:100%;">Submit Request</button>' +
      '  </form>' +
      '  <div id="wlDone" class="hidden" style="margin-top:14px;padding:12px 14px;border-radius:8px;background:var(--emerald-soft);border:1px solid #A7F3D0;font-size:13.5px;color:#065F46;"></div>' +
      '</div>';
    document.body.appendChild(wrap);
    wrap.addEventListener("click", function (e) { if (e.target === wrap) closeWaitlist(); });
    document.getElementById("wlClose").addEventListener("click", closeWaitlist);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") { closeWaitlist(); closeAuthModal(); } });
    document.getElementById("wlForm").addEventListener("submit", function (e) {
      e.preventDefault();
      submitLead({
        email: document.getElementById("wlEmail").value.trim(),
        track: document.getElementById("wlCourse").value,
        source: "program_request",
      }, document.getElementById("wlDone"));
    });
  }

  function openWaitlist(courseTitle) {
    ensureWaitlistModal();
    document.getElementById("wlCourse").value = courseTitle || "DeskSide Academy Programs";
    document.getElementById("wlDone").classList.add("hidden");
    document.getElementById("waitlistModal").classList.add("open");
  }

  function closeWaitlist() {
    const m = document.getElementById("waitlistModal");
    if (m) m.classList.remove("open");
  }

  function submitLead(payload, feedbackEl) {
    apiFetch("/api/leads", { method: "POST", body: payload })
      .then(function () {
        showToast("Subscribed: " + payload.email);
        if (feedbackEl) {
          feedbackEl.innerHTML = "<strong>You're on the list.</strong> Updates will be sent to <strong>" + esc(payload.email) + "</strong>.";
          feedbackEl.classList.remove("hidden");
        }
      })
      .catch(function () {
        if (feedbackEl) {
          feedbackEl.innerHTML = "Please email <a href='mailto:matt@gironagency.com' style='font-weight:600;'>matt@gironagency.com</a> directly.";
          feedbackEl.classList.remove("hidden");
        }
      });
  }

  document.addEventListener("click", function (e) {
    const copyBtn = e.target.closest("[data-copy]");
    if (copyBtn) { e.preventDefault(); copyText(copyBtn.getAttribute("data-copy"), copyBtn.getAttribute("data-copy-label") || "Copied"); return; }
    const wlBtn = e.target.closest("[data-waitlist]");
    if (wlBtn) { e.preventDefault(); openWaitlist(wlBtn.getAttribute("data-waitlist")); }
  });

  window.DESKSIDE_UI = { esc, ICONS, renderShell, showToast, copyText, openWaitlist, submitLead };
  window.DESKSIDE_API = { apiFetch, getUser: function () { return currentUser; }, refreshUser, openAuthModal, launchDemo, logout, onAuthChange };
})();
