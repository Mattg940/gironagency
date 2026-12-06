/**
 * DeskSide Academy (gironagency.com) — Shared UI Shell, Countdown, Copy & Lead Engine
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

  /* ---------- Render Shared Header + Promo Countdown Ribbon ---------- */
  function renderShell(activePage) {
    const headerHost = document.getElementById("siteHeader");
    if (headerHost) {
      const links = [
        ["index.html", "Courses & Coupons", "home"],
        ["roadmaps.html", "Roadmaps", "roadmaps"],
        ["diagnostic.html", "Free Diagnostic", "diagnostic"],
        ["guides.html", "Study Guides", "guides"],
        ["vault.html", "285 Vault", "vault"],
        ["enterprise.html", "Enterprise", "enterprise"],
        ["about.html", "Instructor", "about"],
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
        '    <span><strong>LIVE LAUNCH:</strong> All 4 Anthropic Claude Certifications (1,440 Qs) — 100 Free Seed Seats + $9.99 Best Price</span>' +
        '    <span class="countdown-pill" id="promoCountdown">Ends Dec 11</span>' +
        '    <a class="promo-link" href="index.html#live-coupons">Claim Direct Coupon →</a>' +
        '  </div>' +
        '</div>' +
        '<header class="topbar">' +
        '  <div class="topbar-inner">' +
        '    <a class="brand-lockup" href="index.html">' +
        '      <img src="assets/deskside_academy_logo.png" alt="DeskSide Academy Logo" />' +
        '      <div>' +
        '        <div class="brand-name">DeskSide Academy</div>' +
        '        <div class="brand-sub">gironagency.com · Matthew D. Giron, MBA</div>' +
        '      </div>' +
        '    </a>' +
        '    <button class="nav-toggle" id="navToggle" aria-label="Toggle Menu">☰</button>' +
        '    <nav class="nav-links" id="navLinks">' +
        navHtml +
        '      <a href="index.html#live-coupons" class="nav-cta">$9.99 / Free Seats</a>' +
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
        '            <div class="brand-name">DeskSide Academy</div>' +
        '            <div class="brand-sub">Giron Agency · gironagency.com</div>' +
        '          </div>' +
        '        </a>' +
        '        <p style="margin:0 0 12px;max-width:340px;line-height:1.6;">' +
        '          Institutional-grade AI, Cloud, Coding &amp; CFO Financial Modeling exam prep by <strong>Matthew D. Giron, MBA</strong> — ' +
        (m.totalUdemyCourses || 130) + '+ courses across English, Japanese, Spanish &amp; Portuguese.' +
        '        </p>' +
        '        <p style="margin:0;">Direct &amp; B2B PO Inquiries: <a href="mailto:' + email + '" style="color:#FDE68A;">' + email + '</a></p>' +
        '      </div>' +
        '      <div>' +
        '        <h4>Learning Hub</h4>' +
        '        <ul>' +
        '          <li><a href="index.html#live-coupons">Live 97% Direct Coupons</a></li>' +
        '          <li><a href="roadmaps.html">Certification Roadmaps</a></li>' +
        '          <li><a href="diagnostic.html">Free 12-Track Simulator</a></li>' +
        '          <li><a href="guides.html">Free 2-Page PDF Cram Sheets</a></li>' +
        '          <li><a href="index.html#full-catalog">Full 130-Course Directory</a></li>' +
        '        </ul>' +
        '      </div>' +
        '      <div>' +
        '        <h4>Direct &amp; B2B</h4>' +
        '        <ul>' +
        '          <li><a href="vault.html">285-Workbook CFO &amp; AI Vault</a></li>' +
        '          <li><a href="enterprise.html">SCORM 1.2 Corporate LMS</a></li>' +
        '          <li><a href="enterprise.html#quote">Enterprise ROI Calculator</a></li>' +
        '          <li><a href="guides.html#books">Amazon DeskSide Guides</a></li>' +
        '          <li><a href="about.html">Instructor &amp; QA Standards</a></li>' +
        '        </ul>' +
        '      </div>' +
        '      <div>' +
        '        <h4>Official Channels</h4>' +
        '        <ul>' +
        '          <li><a href="' + udemy + '" target="_blank" rel="noopener">Udemy Instructor Profile ↗</a></li>' +
        '          <li><a href="' + gh + '" target="_blank" rel="noopener">GitHub Open Study Guide ↗</a></li>' +
        '          <li><a href="' + li + '" target="_blank" rel="noopener">LinkedIn (Matthew Giron) ↗</a></li>' +
        '          <li><a href="go/ccar-f/" target="_blank" rel="noopener">Quick Link: /go/ccar-f ↗</a></li>' +
        '          <li><a href="sitemap.xml">XML Sitemap</a></li>' +
        '        </ul>' +
        '      </div>' +
        '    </div>' +
        '    <div class="footer-bottom">' +
        '      <span>© 2026–2027 Giron Agency / DeskSide Academy. Independent exam preparation — not affiliated with or endorsed by Anthropic, AWS, Microsoft, Databricks, Snowflake, Google, NVIDIA, Oracle, or CompTIA.</span>' +
        '      <span>gironagency.com · Powered by Cloudflare Pages</span>' +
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
        el.textContent = "Evergreen 97% Direct Rate Active";
        return;
      }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      el.textContent = d + "d " + String(h).padStart(2, "0") + "h " + String(m).padStart(2, "0") + "m " + String(s).padStart(2, "0") + "s left";
    }
    tick();
    setInterval(tick, 1000);
  }

  /* ---------- Universal Launch Alert & Monthly Coupon Modal ---------- */
  function ensureWaitlistModal() {
    if (document.getElementById("waitlistModal")) return;
    const wrap = document.createElement("div");
    wrap.id = "waitlistModal";
    wrap.className = "modal-backdrop";
    wrap.innerHTML =
      '<div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="wlTitle">' +
      '  <button class="modal-close" id="wlClose" aria-label="Close">×</button>' +
      '  <span class="tag tag-live">Launch Coupon Alert · 97% Direct</span>' +
      '  <h3 id="wlTitle" style="font-size:23px;margin:10px 0 6px;">Lock Your $9.99 Launch Coupon</h3>' +
      '  <p id="wlSub" style="font-size:14px;color:var(--ink-500);margin:0 0 18px;">Get first-access notification plus a 100-seat free study link or $9.99 launch coupon the moment this track goes live on Udemy.</p>' +
      '  <form id="wlForm" style="display:grid;gap:12px;">' +
      '    <div>' +
      '      <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px;">Selected Track / Course</label>' +
      '      <input id="wlCourse" class="input" type="text" readonly style="width:100%;background:var(--paper-100);font-weight:600;" />' +
      '    </div>' +
      '    <div>' +
      '      <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px;">Your Email Address</label>' +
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
      '    <button type="submit" class="btn btn-brass" style="width:100%;">Reserve Launch Coupon + Free Cram Sheet</button>' +
      '  </form>' +
      '  <div id="wlDone" class="hidden" style="margin-top:14px;padding:16px;border-radius:11px;background:#ECFDF5;border:1px solid #10B981;font-size:13.5px;color:#065F46;"></div>' +
      '</div>';
    document.body.appendChild(wrap);

    wrap.addEventListener("click", function (e) {
      if (e.target === wrap) closeWaitlist();
    });
    document.getElementById("wlClose").addEventListener("click", closeWaitlist);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeWaitlist();
    });

    document.getElementById("wlForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const course = document.getElementById("wlCourse").value;
      const email = document.getElementById("wlEmail").value.trim();
      const lang = document.getElementById("wlLang").value;
      submitLead({ email: email, track: course, locale: lang, source: "course_waitlist_modal" }, document.getElementById("wlDone"));
    });
  }

  function openWaitlist(courseTitle, locale) {
    ensureWaitlistModal();
    document.getElementById("wlCourse").value = courseTitle || "Monthly Best-Price Udemy Coupon Drop";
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
        showToast("Subscribed! Check your inbox for launch coupons.");
        if (feedbackEl) {
          feedbackEl.innerHTML = "<strong>You're on the VIP launch list!</strong> We'll send your $9.99 / free study coupon directly to <strong>" + esc(payload.email) + "</strong>. Meanwhile, download all <a href='guides.html' style='font-weight:700;text-decoration:underline;'>10 Free 2-Page PDF Cram Sheets</a>.";
          feedbackEl.classList.remove("hidden");
        }
      }).catch(function () {
        if (feedbackEl) {
          feedbackEl.innerHTML = "<strong>Saved!</strong> Confirm via email in one click so we deliver your launch code directly: <a href='" + mailHref + "' style='font-weight:700;text-decoration:underline;'>Confirm via Email →</a>";
          feedbackEl.classList.remove("hidden");
        }
      });
    } else {
      showToast("Saved for " + payload.email + "!");
      if (feedbackEl) {
        feedbackEl.innerHTML =
          "<strong>Reserved for " + esc(payload.email) + "!</strong> Tap below to send a 1-click confirmation straight to Matthew's desk so your launch code is prioritized, or grab our <a href='guides.html' style='font-weight:700;text-decoration:underline;'>10 Free PDF Cram Sheets</a> now:<br />" +
          "<a class='btn btn-navy btn-xs' style='margin-top:10px;' href='" + mailHref + "'>1-Click Email Confirmation →</a>";
        feedbackEl.classList.remove("hidden");
      }
    }
  }

  /* ---------- Global Click Delegation for Copy & Waitlist Buttons ---------- */
  document.addEventListener("click", function (e) {
    const copyBtn = e.target.closest("[data-copy]");
    if (copyBtn) {
      e.preventDefault();
      copyText(copyBtn.getAttribute("data-copy"), copyBtn.getAttribute("data-copy-label") || "Coupon copied");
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
