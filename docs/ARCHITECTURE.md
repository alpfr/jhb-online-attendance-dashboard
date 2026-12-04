# Architecture

## In one picture

```
Executive or admin (phone, iPad, laptop)
        |
        |  HTTPS
        v
Identity-Aware Proxy      signs the person in with their Google account and
        |                 checks they are allowed to open this service
        v
Cloud Run service         one container: FastAPI app serving the page and a
        |                 small JSON API; scales to zero when idle
        v
Firestore                 one document per count
```

Everything runs in one Google Cloud project (currently `alpfr-splunk-integration`
in `us-east4`, with Firestore in `nam5`), either inside the church's
organization or in an operator's project using an External custom OAuth client
for IAP.

## Why these choices

| Choice | Reason |
|---|---|
| Cloud Run, not GKE | One small app with a handful of users. No cluster to pay for or maintain; it scales to zero between visits |
| Firestore, not Cloud SQL | A few thousand small records. No always-on database instance |
| Identity-Aware Proxy | The app holds no passwords and has no sign-in code. Access is managed with IAM |
| No JavaScript libraries | Nothing is fetched from a third party when the page loads, and there is nothing to keep patched in the browser |
| Statistics computed in the browser | The whole dataset is small enough to send once. Changing the date range is instant and costs no server calls |

## The data

One Firestore collection, `counts`. One document per count:

| Field | Example | Meaning |
|---|---|---|
| `date` | `2026-11-29` | Day of the service or program |
| `kind` | `service` or `program` | Weekly service or seasonal program |
| `group` | `jhb`, `bible`, `40-days-2026` | Which service or program, by key |
| `channel` | `youtube`, `zoom`, `inperson` | Where the people were counted |
| `count` | `539` | Whole number, 0 or more |
| `by` | `tadesanya@jesushousebaltimore.org` | Who saved it |
| `at` | `2026-12-03T17:20:11+00:00` | When it was saved |

The document id is `<date>~<group>~<channel>`. Saving the same date, group and
channel again replaces the earlier number, so a correction never creates a
duplicate.

A count that was not taken has no document. A count of 0 means it was taken
and nobody was there. Averages skip dates with no document.

This is the single input format for every report. In-person attendance is the
channel `inperson`. A new program is a new group.

## Configuration

`app/config.json` lists the channels and the groups (services and programs)
with their names and the channels each one uses. It is part of the container,
so changing it means deploying again. See `docs/OPERATIONS.md`.

## The API

| Call | Who | Does |
|---|---|---|
| `GET /` | anyone signed in | The page |
| `GET /api/me` | anyone signed in | `{email, admin}` |
| `GET /api/config` | anyone signed in | Channels and groups |
| `GET /api/counts` | anyone signed in | Every count: date, kind, group, channel, count |
| `POST /api/counts` | admins | Save or clear the counts for one date and group |
| `GET /healthz` | anyone signed in | Liveness |

`GET /api/counts` leaves out `by` and `at`, so viewers do not see who entered
a number.

The server caches the full list for 30 seconds and clears the cache on every
save, so one page load is at most one Firestore read of the collection.

## Security

| Concern | How it is handled |
|---|---|
| Who can reach the app | Cloud Run refuses unauthenticated calls. IAP admits only principals granted `roles/iap.httpsResourceAccessor` on this service |
| Who can change data | The server checks the signed-in address against `ADMIN_EMAILS` on every save. Hiding the tab in the page is a convenience, not the control |
| What the app itself can do | Its service account has `roles/datastore.user` and nothing else |
| Input | Dates, groups, channels and counts are validated on the server. The page writes all text with `textContent`, never as HTML |
| Secrets | The app stores no API keys or passwords. When cross-org IAP uses a custom OAuth client, its credentials live in GCP IAP settings rather than the repo or container |
| Audit | Each count records who saved it and when. Cloud Run request logs and IAP audit logs record access |
| Data location | Firestore, in the location set at setup, in the church's project |

Known limit: the app trusts the email header IAP adds unless `IAP_AUDIENCE` is
set (see `docs/DEPLOYMENT.md`, Optional hardening). That is safe while IAP is
the service's only entry point.

The data is attendance counts. It holds no names of attendees and no
financial or personal records.

## Cost

Cloud Run bills only while handling requests, and Firestore bills per read,
write and stored gigabyte, each with a free allowance. At this size, a few
people opening a page a few times a week and about 900 small documents, usage
should sit inside those allowances. Confirm against current Google Cloud
pricing, and set a budget alert.

## What is not built

- **A weekly "report is ready" notice.** A scheduled email needs a mail
  provider and a caller that can get through IAP. Until that is added, send
  the link by a recurring calendar reminder or a scheduled email from Google
  Workspace.
- **Finer roles.** There are two: viewer and admin. An admin can enter counts
  for any service or program.
- **Editing the list of programs in the app.** It is done in `config.json`.
- **Other church entities** (school, event center). The data model allows it
  with a new field; the access rules for separate entities are not designed
  here.
