# Deployment

Deploys the app to Cloud Run behind Google sign-in (Identity-Aware Proxy).
Four scripts, run in order. Allow about 30 minutes the first time.

Tested on 2026-12-03 against GCP project `alpfr-splunk-integration` (`us-east4`,
Firestore `nam5`), including cross-organization IAP access for
`@jesushousebaltimore.org` accounts.

## Before you start

You need:

1. **A Google Cloud project** with billing enabled. Creating it while signed in
   as a `jesushousebaltimore.org` account places it inside the church's
   organization so the default Google-managed IAP client works automatically.
   If the project sits in a different organization (such as the current
   `alpfr-splunk-integration` deployment), follow the cross-organization OAuth
   step under Troubleshooting.
2. **Owner or Editor on that project** for the person deploying, plus the
   ability to set IAM policy.
3. **The gcloud CLI**, signed in: `gcloud auth login`.
4. **Python 3.10 or newer**, for the seed step.

Decide:

- **Who are the admins?** They can enter and correct counts.
- **Who are the viewers?** They can open the dashboard and nothing else. A
  Google Group such as `executives@jesushousebaltimore.org` is easier to keep
  up to date than a list of people.

## Step 0: configure

```bash
cp scripts/config.env.example scripts/config.env
```

Edit `scripts/config.env`:

| Setting | Meaning |
|---|---|
| `PROJECT_ID` | The church's project id |
| `REGION` | Cloud Run region. `us-east4` (Northern Virginia) is close to Baltimore |
| `FIRESTORE_LOCATION` | Where the data lives. `nam5` is US multi-region. It cannot be changed later |
| `ADMIN_EMAILS` | Comma-separated addresses of the people who enter counts |
| `ACCESS_MEMBERS` | Space-separated IAM members who may open the app: admins and viewers |

Every admin must also be in `ACCESS_MEMBERS`, or they cannot reach the app at
all.

## Step 1: set up the project

```bash
CLOUDSDK_CORE_DISABLE_PROMPTS=1 scripts/00-setup.sh
```

It enables the Cloud Run, Cloud Build, Artifact Registry, Firestore and IAP
APIs; creates the Firestore database if there is none; creates the app's
service account; and gives that account `roles/datastore.user`, which is all
it needs. (`CLOUDSDK_CORE_DISABLE_PROMPTS=1` prevents non-TTY prompt stalls
during database creation.)

## Step 2: deploy

```bash
CLOUDSDK_CORE_DISABLE_PROMPTS=1 scripts/01-deploy.sh
```

It builds the container from this folder with Cloud Build and deploys it with:

- `--no-allow-unauthenticated`: the service refuses anonymous calls
- `--iap`: Identity-Aware Proxy in front, enabled directly on the service
- `--min-instances 0`: nothing runs, and nothing is billed for compute, while
  nobody is using it
- `--max-instances 2`: a ceiling on cost
- `--set-env-vars "^|^ADMIN_EMAILS=...|COUNTS_COLLECTION=..."`: uses `|` as the
  delimiter so `@` and commas inside `ADMIN_EMAILS` are preserved

It then lets the IAP service agent invoke the service, and prints the URL.

The first deploy creates the `cloud-run-source-deploy` Artifact Registry
repository (automatically approved when `CLOUDSDK_CORE_DISABLE_PROMPTS=1` is
set).

Reference: https://cloud.google.com/run/docs/securing/identity-aware-proxy-cloud-run

## Step 3: grant access

```bash
scripts/02-grant-access.sh
```

It gives each member in `ACCESS_MEMBERS` the role
`roles/iap.httpsResourceAccessor` on this one service, then prints who has
access.

## Step 4: load the 2026 data

```bash
gcloud auth application-default login
scripts/03-seed.sh
```

It loads `seed/counts.csv` (834 counts) into Firestore. It can be run again
without creating duplicates, and it never deletes.

## Check it works

Open the URL from step 2 in a browser.

| Check | Expected |
|---|---|
| Signed in as an admin | Three tabs: Services, Programs, Enter counts |
| Signed in as a viewer | Two tabs: Services, Programs. No Enter counts |
| Signed in as someone not in `ACCESS_MEMBERS` | Google's "You don't have access" page |
| Not signed in | Google's sign-in page |
| Services, All dates, JHB Sunday | Average 971 a week across 48 recorded weeks |
| Services, All dates, Bible Study | Average 367 a week across 40 recorded weeks |
| Services, Last 4 weeks, JHB Sunday | Average 907, −3.2% on the period before |
| Programs, 40 Days Prayer & Fasting | Average per day 139.7, peak 450 on Nov 3, 32 of 40 days reported |

Then, as an admin, test the entry form: choose JHB Sunday and 2026-11-29,
change YouTube from 539 to 540, save, and confirm the Services figures move.
Change it back to 539 and save again.

## After the first deploy

- **Changing code or `app/config.json`:** run `scripts/01-deploy.sh` again.
- **Changing admins:** edit `ADMIN_EMAILS` and run `scripts/01-deploy.sh`.
- **Changing who can open the app:** edit `ACCESS_MEMBERS` and run
  `scripts/02-grant-access.sh`. To remove someone, see `docs/OPERATIONS.md`.

## Optional hardening

- **Verify the IAP signature in the app.** By default the app trusts the
  email header IAP adds, which is safe while IAP is the only way in. To verify
  the signed header as well, set the `IAP_AUDIENCE` environment variable on the
  service. Take the exact audience string for a Cloud Run service from
  https://cloud.google.com/iap/docs/signed-headers-howto; the app then rejects
  any request whose signature or audience does not match.
- **Custom domain.** Map something like `attendance.jesushousebaltimore.org`
  to the service so executives see a church address.
- **Budget alert.** Set a small monthly budget with an email alert on the
  project so an unexpected charge is noticed.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `--iap` is not recognized | The gcloud CLI is old. Run `gcloud components update`. The flag started under `gcloud beta run deploy` |
| `You don't have access` for external-org users (e.g. `@jesushousebaltimore.org` on an `alpfr.com` project) | Cloud Run's default Google-managed IAP OAuth client only admits users in the project's own Google Cloud organization. Create an **External** Web application OAuth client under **Google Auth Platform > Audience & Clients** with redirect URI `https://iap.googleapis.com/v1/oauth/clientIds/<CLIENT_ID>:handleRedirect`, add users as Test users (or publish), and bind it to IAP via `gcloud beta iap settings set` (never commit the Client Secret). Clear old cookies with `?gcp-iap-mode=CLEAR_LOGIN_COOKIE` |
| IAP asks to configure an OAuth consent screen | The project is outside an organization, or it is the first use of IAP. Follow the prompt once in the console |
| "The IAP service account is not provisioned" | Run `gcloud beta services identity create --service=iap.googleapis.com --project PROJECT_ID`, then `scripts/01-deploy.sh` again |
| Signed in but "You don't have access" (same org) | The account is not in `ACCESS_MEMBERS`, or the grant has not taken effect yet. It can take a few minutes |
| The page loads but shows "The numbers could not be loaded" | The service account cannot read Firestore, or the database does not exist. Rerun `scripts/00-setup.sh` and read the service logs |
| The page loads with no data | The seed step was not run, or `COUNTS_COLLECTION` differs between deploy and seed |
| An admin does not see Enter counts | Their address is not in `ADMIN_EMAILS` exactly as Google reports it. The page footer shows the signed-in address |
| `pytest` fails with `No module named 'app'` | Run `.venv/bin/python -m pytest` from the repo root instead of `.venv/bin/pytest` directly |

Logs: `gcloud run services logs read SERVICE --region REGION --project PROJECT_ID`

## Removing everything

```bash
gcloud run services delete SERVICE --region REGION --project PROJECT_ID
```

The data stays in Firestore until the collection or the project is deleted.
Export it first (see `docs/OPERATIONS.md`).
