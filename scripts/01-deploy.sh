#!/usr/bin/env bash
# Build the container from this folder and deploy it to Cloud Run behind
# Identity-Aware Proxy. Run again after any code or config.json change.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
cd "$ROOT"

say "Deploying $SERVICE to Cloud Run in $REGION"
# "^|^" makes "|" the separator, so "@" and commas inside ADMIN_EMAILS are kept.
gcloud beta run deploy "$SERVICE" \
  --source . \
  --project "$PROJECT_ID" \
  --region "$REGION" \
  --service-account "$SERVICE_ACCOUNT" \
  --no-allow-unauthenticated \
  --iap \
  --min-instances 0 \
  --max-instances 2 \
  --memory 512Mi \
  --set-env-vars "^|^ADMIN_EMAILS=${ADMIN_EMAILS}|COUNTS_COLLECTION=${COUNTS_COLLECTION}"

say "Letting Identity-Aware Proxy call the service"
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
gcloud run services add-iam-policy-binding "$SERVICE" \
  --project "$PROJECT_ID" --region "$REGION" \
  --member "serviceAccount:service-${PROJECT_NUMBER}@gcp-sa-iap.iam.gserviceaccount.com" \
  --role roles/run.invoker >/dev/null

say "Service URL"
gcloud run services describe "$SERVICE" --project "$PROJECT_ID" --region "$REGION" --format='value(status.url)'
echo "Next: scripts/02-grant-access.sh, then scripts/03-seed.sh"
