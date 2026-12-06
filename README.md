# DeskSide Academy — `gironagency.com`

[![Live Site](https://img.shields.io/badge/Live_Hub-gironagency.com-B6873A?style=for-the-badge)](https://gironagency.com/)
[![Udemy Instructor](https://img.shields.io/badge/Udemy-Matthew_D._Giron,_MBA-0EA5E9?style=for-the-badge&logo=udemy&logoColor=white)](https://www.udemy.com/user/matt-giron-2/)
[![Free Simulator](https://img.shields.io/badge/12--Track_Simulator-144_Free_Qs-10B981?style=for-the-badge)](https://gironagency.com/diagnostic.html)

Official static web hub for **DeskSide Academy** (*Giron Agency*), founded by **Matthew D. Giron, MBA** — built for **GitHub Pages** (`CNAME` → `gironagency.com`) and **Cloudflare Pages** (`wrangler.jsonc`) with zero server cost (`$0/mo`).

## What's Included

- **97%-Direct Udemy Coupon Command Center (`index.html` + `/go/<slug>/`)** — Auto-expiring smart short links (`gironagency.com/go/ccar-f/`, `/go/ccao-f/`, `/go/ccdv-f/`, `/go/ccar-p/`) that route to the active `$9.99` or capped `100`-seat free coupon and automatically fall back to evergreen direct referral links after expiration.
- **Interactive 12-Track Exam Simulator (`diagnostic.html`)** — 144 original scenario questions sampled from audited Udemy CSVs with Timed Exam Mode, Instant Review Mode, flag-for-review pills, domain mastery bar charts, and shareable score cards.
- **2027 Certification & Career Roadmaps (`roadmaps.html`)** — 5 structured tracks (Anthropic Claude, Multi-Cloud & Data Engineering, CFO Excel + AI, AI Security & Governance, Modern Coding & Python 3.15).
- **Free SEO Study Guides & 10 Printable 2-Page PDF Cram Sheets (`guides.html` + `downloads/`)** — Real Letter-size PDF reference guides, on-page Anthropic domain blueprint tables, 2026–2027 replaced exam-code radar, and published *DeskSide Guides* books.
- **285-Workbook Commercial CFO & AI Vault (`vault.html`)** — Searchable explorer across all 285 Microsoft Excel COM-audited `.xlsx` workbooks (`112,507` formulas, `0` errors).
- **Enterprise B2B & SCORM 1.2 LMS Portal (`enterprise.html`)** — Live team ROI calculator vs. CFI & Maven Teams, zero-CDN SCORM 1.2 specs, and print-to-PDF procurement one-pager.
- **Global 4-Language Directory (`EN · 日本語 · Español · Português`)** — 130 unified courses with visual cover grid & compact table toggle.

## Updating Monthly Coupons or New Launch Waves (1 Command)

1. Update `research/LIVE_COUPONS_LEDGER.json` (or `research/UDEMY_LAUNCH_QUEUE.json`) in the main Udemy workspace.
2. Regenerate `data.js`, `/go/` redirects, `sitemap.xml`, covers, and PDFs:
   ```powershell
   py pipeline/enterprise_revenue/build_deskside_site.py
   ```
3. Commit and push `site/` to your GitHub Pages repository.

## Connecting Email Waitlists & Gumroad/Stripe Checkout

Edit `config.js` (no HTML edits needed):
- Set `waitlistEndpoint` to your Formspree, Kit (ConvertKit), Beehiiv, or Cloudflare Worker URL.
- Set `checkoutUrls.singleVault`, `masterVault`, and `teamVault` to your live Stripe or Gumroad checkout links.
