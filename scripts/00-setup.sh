#!/usr/bin/env bash
# One-time project setup: APIs, the Firestore database, and the app's service account.
# Safe to run again; each step is skipped if it is already done.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"

say "Enabling APIs in $PROJECT_ID"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  firestore.googleapis.com iap.googleapis.com --project "$PROJECT_ID"

say "Firestore database"
if gcloud firestore databases describe --database="(default)" --project "$PROJECT_ID" >/dev/null 2>&1; then
  echo "The (default) database already exists."
else
  gcloud firestore databases create --database="(default)" --location="$FIRESTORE_LOCATION" \
    --type=firestore-native --project "$PROJECT_ID"
fi

say "Service account $SERVICE_ACCOUNT"
if gcloud iam service-accounts describe "$SERVICE_ACCOUNT" --project "$PROJECT_ID" >/dev/null 2>&1; then
  echo "The service account already exists."
else
  gcloud iam service-accounts create "$SERVICE_ACCOUNT_NAME" --display-name "JHB attendance app" --project "$PROJECT_ID"
fi

say "Letting the app read and write Firestore, and nothing else"
gcloud projects add-iam-policy-binding "$PROJECT_ID" --member "serviceAccount:$SERVICE_ACCOUNT" \
  --role roles/datastore.user --condition=None >/dev/null

say "Setup finished. Next: scripts/01-deploy.sh"
