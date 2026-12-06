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
  - Server-side graded Certification Exam Engine + SM-2 Spaced Repetition across 26 tracks / 4,680 D1 questions (`/api/exams/*`)
  - Cryptographically signed HMAC-SHA256 verifiable certificates (`/api/certificates/*`)
  - Enterprise B2B Team & Cohort Admin + Compliance Audit CSV export (`/api/org/*`)

## Interactive Workbenches
- `/learn.html` — 8 Flagship Interactive Courses (`495` real authored multi-scene lessons & guided Excel coaching)
- `/labs.html` — `93` Auto-Graded Coding Labs (`Pyodide` Python 3 Wasm, `SQL.js` SQLite3, Claude Architect JS) + Jupyter-Style Multi-Cell Python Notebook
- `/models.html` — Live Excel Formula DAG Engine (`24` real `.xlsx` workbooks / `5,411` live formulas) + 5 Apache ECharts Quant/FinOps Simulators + 5 Mermaid.js Blueprints
- `/diagnostic.html` — 26-Track Proctored Certification Exam Center (`4,680` verified questions in D1)
- `/dashboard.html` — Authenticated Learner Command Dashboard & ECharts Skill Radar
- `/verify.html` — Public HMAC-SHA256 Cryptographic Certificate Verification & Printable Diploma
- `/admin.html` — Enterprise B2B Team & Cohort Admin Console + Compliance Audit CSV Export
- `/opensource.html` — 48 Verified Open-Source GitHub Repositories (`3.02M+` stars)

## Rebuild & Sync Commands
```powershell
py pipeline/enterprise_revenue/build_deskside_site.py
py pipeline/enterprise_revenue/build_platform_content.py
node pipeline/enterprise_revenue/seed_d1_exams.mjs cb33f69f-81b8-47e4-95b3-6cedddac80ed
node pipeline/enterprise_revenue/deploy_cloudflare_pages.mjs --project gironagency --upload-only
```
