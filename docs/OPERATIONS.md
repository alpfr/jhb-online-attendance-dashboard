# Operations

Day-to-day tasks once the app is running. `PROJECT_ID`, `REGION` and `SERVICE`
are the values in `scripts/config.env`.

## Enter the week's counts

An admin opens the app, taps **Enter counts**, picks the service or program
and the date, types a number per channel and saves. The dashboard updates at
once.

- Leave a box empty if no count was taken.
- Type 0 only if the count was taken and nobody was there.
- To correct a past date, pick it: the boxes fill with what is saved.
- Emptying a box and saving removes that count.

## Add a program (for example 14 Days of Glory)

It is already listed in `app/config.json` without dates. When the dates are
known, set them:

```json
{"key": "14-days-of-glory-2027", "name": "14 Days of Glory", "kind": "program",
 "start": "2027-02-01", "end": "2027-02-14", "channels": ["zoom"]}
```

Then run `scripts/01-deploy.sh`.

For a new program, add a block like it to `groups`:

- `key`: lowercase letters, digits and hyphens. Include the year, because the
  key identifies one run. Never change a key after counts are saved under it.
- `start` and `end`: used for "days reported, N of M" and week numbering.
- `channels`: the boxes shown on the entry form, in order.

Each program run is compared with the one before it by average per day.

## Add in-person attendance

Add `"inperson"` to the `channels` list of each service that will record it,
then deploy. The entry form gains an In person box.

Before doing this, decide how it should read. As built, every channel of a
service is added into that service's weekly figure, so in-person would be
added to online. If the executives want in-room and online shown side by side,
that is a change to the page, not only to `config.json`.

## Add a channel or a service

- **Channel:** add it to `channels` at the top of `config.json` with its
  display name, and to each group that uses it.
- **Service:** add a block to `groups` with `"kind": "service"` and a `when`
  label such as `"Sundays"`.

Deploy after either change.

## Give or remove access

- **Viewer or admin, add:** put the member in `ACCESS_MEMBERS` and run
  `scripts/02-grant-access.sh`. *(If the GCP project is in a different org and the
  OAuth consent screen is still in Testing mode, also add external users under
  **Google Auth Platform > Audience > Test users**.)*
- **Admin, add or remove:** edit `ADMIN_EMAILS` and run `scripts/01-deploy.sh`.
- **Remove someone's access to the app:**

```bash
gcloud beta iap web remove-iam-policy-binding \
  --project PROJECT_ID --region REGION \
  --resource-type cloud-run --service SERVICE \
  --member user:person@jesushousebaltimore.org \
  --role roles/iap.httpsResourceAccessor
```

Also take them out of `ACCESS_MEMBERS` so the next run does not add them back.
If access is given through a Google Group, remove them from the group instead.

## Back up the data

Export the collection to a Cloud Storage bucket:

```bash
gcloud firestore export gs://BUCKET_NAME/backups/$(date +%F) \
  --collection-ids=counts --project PROJECT_ID
```

A monthly export is enough at this size. For a quick copy without Cloud
Storage, open `/api/counts` in the browser as any signed-in user and save the
JSON it returns.

## Load counts in bulk

Put rows in a CSV with the header `date,kind,group,channel,count` and run:

```bash
GOOGLE_CLOUD_PROJECT=PROJECT_ID .venv/bin/python scripts/seed.py path/to/file.csv
```

Rows replace any saved count with the same date, group and channel.

## See what happened

```bash
gcloud run services logs read SERVICE --region REGION --project PROJECT_ID --limit 100
```

Each saved count also carries who saved it and when, in its `by` and `at`
fields in Firestore.

## Update the app

Change the code or `config.json`, run the tests, deploy:

```bash
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/python -m pytest
scripts/01-deploy.sh
```

Cloud Run keeps earlier revisions. To go back to the previous one:

```bash
gcloud run revisions list --service SERVICE --region REGION --project PROJECT_ID
gcloud run services update-traffic SERVICE --to-revisions REVISION_NAME=100 \
  --region REGION --project PROJECT_ID
```
