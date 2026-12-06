/**
 * DeskSide Academy (gironagency.com) — Shared Enterprise Platform Shell & Conversion Engine
 */
(function () {
  "use strict";

  const CFG = window.DESKSIDE_CONFIG || {};
  const D = window.DESKSIDE_DATA || {};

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
    }, 2900);
  }

  function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast((label || "Copied") + ": " + text);
      }).catch(function () {
        fallbackCopy(text, label);
      });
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

  /* ---------- Render Enterprise White Header + Live Launch Ribbon ---------- */
  function renderShell(activePage) {
    const headerHost = document.getElementById("siteHeader");
    if (headerHost) {
      const links = [
        ["index.html", "Courses", "home"],
        ["labs.html", "Coding Labs", "labs"],
        ["models.html", "Financial Models", "models"],
        ["diagnostic.html", "Simulators", "diagnostic"],
        ["opensource.html", "Open-Source", "opensource"],
        ["guides.html", "Cram Sheets", "guides"],
        ["vault.html", "285 Vault", "vault"],
        ["enterprise.html", "For Business", "enterprise"],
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
        '    <span><strong>New Launch:</strong> All 4 Anthropic Claude Certifications (1,440 Qs) + Live Python/SQL/Finance Workbenches</span>' +
        '    <span class="countdown-pill" id="promoCountdown">Ends Dec 11</span>' +
        '    <a class="promo-link" href="index.html#live-coupons">Claim $9.99 / Free Seats →</a>' +
        '  </div>' +
        '</div>' +
        '<header class="topbar">' +
        '  <div class="topbar-inner">' +
        '    <a class="brand-lockup" href="index.html">' +
        '      <img src="assets/deskside_academy_logo.png" alt="DeskSide Academy" />' +
        '      <div>' +
        '        <div class="brand-name">DeskSide<span class="dot-accent">.Academy</span></div>' +
        '        <div class="brand-sub">gironagency.com · Enterprise AI &amp; Finance</div>' +
        '      </div>' +
        '    </a>' +
        '    <button class="nav-toggle" id="navToggle" aria-label="Toggle Menu">☰</button>' +
        '    <nav class="nav-links" id="navLinks">' +
        navHtml +
        '      <a href="index.html#live-coupons" class="nav-cta">Claim Coupons</a>' +
        '    </nav>' +
        '  </div>' +
        '</header>';

      const toggle = document.getElementById("navToggle");
      const nav = document.getElementById("navLinks");
      if (toggle && nav) {
        toggle.addEventListener("click", function () {
          nav.classList.toggle("open");
        });
      }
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
        '          Interactive enterprise AI, Cloud, Coding &amp; CFO Financial Modeling platform founded by <strong>Matthew D. Giron, MBA</strong> — ' +
        (m.totalUdemyCourses || 130) + '+ Udemy courses, 18 live browser labs, 6 interactive financial &amp; FinOps models, and 48 open-source GitHub repositories.' +
        '        </p>' +
        '        <p style="margin:0;">Direct &amp; B2B PO Inquiries: <a href="mailto:' + email + '" style="color:#FFFFFF;font-weight:700;">' + email + '</a></p>' +
        '      </div>' +
        '      <div>' +
        '        <h4>Interactive Platform</h4>' +
        '        <ul>' +
        '          <li><a href="labs.html">Live Coding Labs (Python / SQL / JS)</a></li>' +
        '          <li><a href="models.html">Wall Street Financial Models &amp; Graphs</a></li>' +
        '          <li><a href="diagnostic.html">12-Track Free Exam Simulators</a></li>' +
        '          <li><a href="opensource.html">48-Repo Open-Source Library</a></li>' +
        '          <li><a href="roadmaps.html">2027 Certification Roadmaps</a></li>' +
        '        </ul>' +
        '      </div>' +
        '      <div>' +
        '        <h4>Courses &amp; Enterprise</h4>' +
        '        <ul>' +
        '          <li><a href="index.html#live-coupons">Live 97%-Direct Udemy Coupons</a></li>' +
        '          <li><a href="guides.html">10 Free 2-Page PDF Cram Sheets</a></li>' +
        '          <li><a href="vault.html">285-Workbook Commercial CFO Vault</a></li>' +
        '          <li><a href="enterprise.html">SCORM 1.2 Corporate LMS &amp; ROI</a></li>' +
        '          <li><a href="about.html">About Matthew D. Giron, MBA</a></li>' +
        '        </ul>' +
        '      </div>' +
        '      <div>' +
        '        <h4>Ecosystem Links</h4>' +
        '        <ul>' +
        '          <li><a href="' + udemy + '" target="_blank" rel="noopener">Udemy Instructor Profile ↗</a></li>' +
        '          <li><a href="' + gh + '" target="_blank" rel="noopener">GitHub Claude Study Guide ↗</a></li>' +
        '          <li><a href="' + li + '" target="_blank" rel="noopener">LinkedIn (Matthew Giron) ↗</a></li>' +
        '          <li><a href="go/ccar-f/" target="_blank" rel="noopener">Smart Coupon: /go/ccar-f ↗</a></li>' +
        '          <li><a href="sitemap.xml">XML Sitemap</a></li>' +
        '        </ul>' +
        '      </div>' +
        '    </div>' +
        '    <div class="footer-bottom">' +
        '      <span>© 2026–2027 Giron Agency / DeskSide Academy. Independent education platform — not affiliated with or endorsed by Anthropic, AWS, Microsoft, Databricks, Snowflake, Google, NVIDIA, Oracle, or CompTIA.</span>' +
        '      <span>gironagency.com · Powered by Cloudflare Edge</span>' +
        '    </div>' +
        '  </div>' +
        '</footer>';
    }

    ensureWaitlistModal();
  }

  function startCountdown() {
    const el = document.getElementById("promoCountdown");
    if (!el) return;
    const endMs = Date.parse(CFG.launchPromoEndIso || "2026-12-11T04:17:15Z");
    function tick() {
      const diff = endMs - Date.now();
      if (isNaN(diff) || diff <= 0) {
        el.textContent = "Evergreen 97% Direct Rate";
        return;
      }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      el.textContent = d + "d " + String(h).padStart(2, "0") + "h " + String(m).padStart(2, "0") + "m " + String(s).padStart(2, "0") + "s";
    }
    tick();
    setInterval(tick, 1000);
  }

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
      '  <p style="font-size:14px;color:var(--ink-500);margin:0 0 18px;">Get first-access notification plus a 100-seat free study link or $9.99 launch coupon when this track goes live on Udemy.</p>' +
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
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeWaitlist(); });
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
    try {
      const saved = JSON.parse(localStorage.getItem("deskside_waitlist") || "[]");
      saved.push({ ...payload, ts: new Date().toISOString() });
      localStorage.setItem("deskside_waitlist", JSON.stringify(saved));
    } catch (_) {}

    const endpoint = (CFG.waitlistEndpoint || "").trim();
    const contactEmail = CFG.contactEmail || "matt@gironagency.com";
    const subj = encodeURIComponent("DeskSide Launch Coupon Request: " + (payload.track || "All Tracks"));
    const body = encodeURIComponent(
      "Hi Matthew,\n\nPlease add me to the launch coupon list:\n" +
      "- Email: " + payload.email + "\n" +
      "- Track / Course: " + (payload.track || "Monthly Best-Price Coupons") + "\n" +
      "- Language: " + (payload.locale || "en_US") + "\n"
    );
    const mailHref = "mailto:" + contactEmail + "?subject=" + subj + "&body=" + body;

    if (endpoint) {
      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      }).then(function () {
        showToast("Subscribed! Launch coupons reserved for " + payload.email);
        if (feedbackEl) {
          feedbackEl.innerHTML = "<strong>Subscribed!</strong> Launch coupons &amp; new interactive labs will go straight to <strong>" + esc(payload.email) + "</strong>.";
          feedbackEl.classList.remove("hidden");
        }
      }).catch(function () {
        if (feedbackEl) {
          feedbackEl.innerHTML = "<strong>Saved!</strong> Confirm via email in 1 click: <a href='" + mailHref + "' style='font-weight:700;text-decoration:underline;'>Confirm via Email →</a>";
          feedbackEl.classList.remove("hidden");
        }
      });
    } else {
      showToast("Reserved for " + payload.email);
      if (feedbackEl) {
        feedbackEl.innerHTML =
          "<strong>Reserved for " + esc(payload.email) + "!</strong> Click below to prioritize your launch code directly with Matthew, or start practicing in our <a href='labs.html' style='font-weight:700;text-decoration:underline;'>Live Coding Labs</a>:<br />" +
          "<a class='btn btn-navy btn-xs' style='margin-top:10px;' href='" + mailHref + "'>1-Click Email Confirmation →</a>";
        feedbackEl.classList.remove("hidden");
      }
    }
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
})();
