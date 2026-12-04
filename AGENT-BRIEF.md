# Brief for the deploying agent

You are deploying this repository to Google Cloud Run for JHB Church. The owner
is Tola. Read `README.md` and `docs/DEPLOYMENT.md` first; this file says what
to do, in what order, and where to stop.

## Goal

The app is reachable at a Cloud Run URL, behind Google sign-in, with the 2026
data loaded, and every check in `docs/DEPLOYMENT.md` under "Check it works"
passes.

## Rules

1. Work only in the Google Cloud project the owner names. Do not create a
   project, enable billing, or use any other project.
2. Do not enter passwords or complete sign-in screens. Ask the owner to do
   `gcloud auth login` and `gcloud auth application-default login`.
3. Do not make the service public. Never use `--allow-unauthenticated`, and
   never grant access to `allUsers` or `allAuthenticatedUsers`.
4. Grant access only to the members the owner lists. Ask before adding anyone.
5. Do not delete anything in the project: no services, databases, collections
   or IAM bindings that you did not create in this task.
6. Do not change the data in `seed/counts.csv`.
7. If a command fails twice, stop and report the command and its full output.
   Do not work around it by loosening security or switching products.

## Ask the owner before you start

- The project id.
- The admin addresses (people who enter counts).
- The members who may open the app (admins plus viewers), as `user:`,
  `group:` or `domain:` entries.
- Whether `us-east4` and `nam5` are acceptable for the region and the Firestore
  location. The Firestore location cannot be changed later.

## Steps

1. Run `pytest` after `pip install -r requirements-dev.txt`. All tests pass
   before anything is deployed.
2. Copy `scripts/config.env.example` to `scripts/config.env` and fill it in
   with the owner's answers. Show the owner the filled-in file.
3. Run `scripts/00-setup.sh`. Show its output.
4. Run `scripts/01-deploy.sh`. Show its output and the service URL.
5. Run `scripts/02-grant-access.sh`. Show the access list it prints.
6. Run `scripts/03-seed.sh`. It should report 834 counts loaded.
7. Open the service URL in the browser as the owner and go through "Check it
   works" in `docs/DEPLOYMENT.md`.

The scripts have not been run against a live project. If a `gcloud` flag is
rejected, look up its current form in Google's documentation, make the
smallest change that works, and record it.

## Report back

- The service URL.
- Each check from "Check it works" with the value you saw.
- Every command you changed from the scripts as written, and why.
- Anything that did not work, with its output.

## Out of scope

Custom domain, budget alerts, the weekly email notice, and any change to the
app's code or look. Note them as follow-ups if the owner asks.

## Deployment record (2026-12-03)

- **Project / Region / Firestore**: `alpfr-splunk-integration` / `us-east4` / `nam5`
- **Service URL**: `https://jhb-attendance-200624997525.us-east4.run.app`
- **Seed**: `834` counts loaded into Firestore collection `counts`
- **Admins (`ADMIN_EMAILS`)**: `tadesanya@jesushousebaltimore.org`, `itsupport@jesushousebaltimore.org`
- **IAP access (`ACCESS_MEMBERS`)**: `adetola.adesanya@alpfr.com`, `it@jesushousebaltimore.org`, `itsupport@jesushousebaltimore.org`, `tadesanya@jesushousebaltimore.org`
- **Script fix**: Updated `scripts/01-deploy.sh` `--set-env-vars` delimiter from `^@^` to `^|^` because `ADMIN_EMAILS` contains `@`.
- **Cross-org IAP**: Configured a custom External Web OAuth client via `gcloud beta iap settings set` so `@jesushousebaltimore.org` accounts can sign in on the `alpfr.com`-org project.
