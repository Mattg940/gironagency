# DeskSide Academy (`gironagency.com`) — Enterprise Full-Stack LMS

Full-stack interactive enterprise AI, Coding, and Wall Street Financial Modeling teaching platform deployed on **Cloudflare Pages + Cloudflare Workers (`_worker.js`) + Cloudflare D1 (`deskside-academy-db`)**.

## Live Platform Architecture
- **Cloudflare Pages Project:** `gironagency` (`https://gironagency.com`, `https://www.gironagency.com`)
- **Cloudflare D1 Database:** `deskside-academy-db` (`cb33f69f-81b8-47e4-95b3-6cedddac80ed`, bound as `ACADEMY_DB`)
  - Legacy `gironagency-leads` (`2d49a41c-5c9c-4c89-8c64-a5023d4811fb`, bound as `DB`) is preserved untouched.
- **Cloudflare Pages Worker:** `_worker.js` + `_routes.json` (`/api/*`) handling:
  - Web Crypto `PBKDF2-SHA256` auth + `HttpOnly; Secure; SameSite=Lax` sessions (`/api/auth/*`)
  - Cross-device course enrollments, lesson progress, XP, streaks & scene notes (`/api/enrollments`, `/api/progress/*`, `/api/notes`)
  - Auto-graded coding lab & Excel spreadsheet formula submissions (`/api/labs/*`, `/api/workbooks/*`)
  - Server-side graded Certification Exam Engine + SM-2 Spaced Repetition across 72 tracks / 12,960 D1 questions (`/api/exams/*`)
  - Cryptographically signed HMAC-SHA256 verifiable certificates (`/api/certificates/*`)
  - Enterprise B2B Team & Cohort Admin + Compliance Audit CSV export (`/api/org/*`)

## Interactive Workbenches & Static Pages
- `/learn.html` — 8 Flagship Interactive Courses (`495` real authored multi-scene lessons & guided Excel coaching) + 8 static course landing pages under `/courses/<slug>/`
- `/labs.html` — `143` Auto-Graded Coding Labs (Python 3, SQLite 3, JavaScript) + Interactive Python Notebook
- `/models.html` — Live Excel Formula Engine (`48` real `.xlsx` workbooks) + 5 Quant/FinOps Simulators + 5 Architecture Blueprints
- `/diagnostic.html` — 72-Track Proctored Certification Exam Center (`12,960` verified questions in D1) + 72 static exam landing pages under `/exams/<slug>/` with 5 real sample Qs + answers & FAQs each
- `/guides.html`, `/vault.html`, `/roadmaps.html`, `/verify.html`, `/enterprise.html`, `/about.html`
- `/privacy.html`, `/terms.html`, `/refund.html`, `/contact.html`
- `/llms.txt`, `/llms-full.txt`, `/sitemap.xml` (95+ indexable URLs), `/favicon.ico`
- `/dashboard.html`, `/admin.html` (`noindex, nofollow`)

## Rebuild & Sync Commands
```powershell
py pipeline/enterprise_revenue/build_deskside_site.py
py pipeline/enterprise_revenue/build_platform_content.py
py pipeline/claude_code/site_extras/build_extras.py
py pipeline/enterprise_revenue/build_seo_pages.py
node pipeline/enterprise_revenue/seed_d1_exams.mjs cb33f69f-81b8-47e4-95b3-6cedddac80ed
node pipeline/enterprise_revenue/deploy_cloudflare_pages.mjs --project gironagency --upload-only
```
