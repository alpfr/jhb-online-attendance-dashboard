# JHB attendance dashboard

A small web app for JHB Church. Executives open it on a phone or iPad to see
attendance; admins enter the counts in the same app.

- **Services**: JHB Sunday, JHB Charlotte and Bible Study. Average online
  viewers per week, with a date range, a weekly chart, a channel breakdown and
  a month-by-month table.
- **Programs**: seasonal programs counted daily, such as 40 Days Prayer &
  Fasting and 14 Days of Glory. Average per day, peak day and days reported.
- **Enter counts**: shown to admins only. One number per channel for a date.

It runs on Google Cloud Run, keeps its data in Firestore, and uses
Identity-Aware Proxy so people sign in with their Google accounts.

## Where to start

| You want to | Read |
|---|---|
| Deploy it | `docs/DEPLOYMENT.md` |
| Hand the deployment to an agent | `AGENT-BRIEF.md` |
| Understand how it is built | `docs/ARCHITECTURE.md` |
| Add a program, a person or a channel; back up; remove access | `docs/OPERATIONS.md` |
| Try it on a laptop first | `scripts/run-local.sh`, then open http://localhost:8080 |

## What is in the repository

```
app/            the web app (FastAPI) and the page it serves
  config.json   services, programs and channels
  static/       the page: index.html, app.js, app.css
scripts/        setup, deploy, access and seed scripts, in the order to run them
seed/counts.csv all 2026 counts to date, loaded once after the first deploy
tests/          API tests (pytest)
docs/           deployment, architecture and operations
Dockerfile      the container Cloud Run builds
```

## Status

Tested and deployed (2026-12-03):

- **Local tests & app**: API tests pass (`.venv/bin/python -m pytest`, 9 passed) and verified locally against `.local/counts.json`.
- **Live Google Cloud deployment**: Deployed to Cloud Run (`us-east4`) with Firestore (`nam5`) and Identity-Aware Proxy (IAP) in project `alpfr-splunk-integration`, seeded with 834 counts, and verified end-to-end with external-organization Google Workspace accounts (`@jesushousebaltimore.org`) using a custom External OAuth client.
- **Live URL**: `https://jhb-attendance-200624997525.us-east4.run.app` (IAP sign-in required).

## Data in the seed file

834 counts: JHB Sunday and JHB Charlotte from 2026-01-04 to 2026-11-29, Bible
Study from 2026-02-03 to 2026-12-01, and 40 Days Prayer & Fasting from
2026-11-01 to 2026-12-02. Emerge is counted as a channel of JHB Sunday.
