#!/usr/bin/env bash
# Load seed/counts.csv into Firestore. Safe to run again: it rewrites the same
# documents and never deletes anything. Needs: gcloud auth application-default login
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
cd "$ROOT"

python3 -m venv .venv
.venv/bin/pip install --quiet -r requirements.txt
say "Loading seed/counts.csv into Firestore collection '$COUNTS_COLLECTION' in $PROJECT_ID"
GOOGLE_CLOUD_PROJECT="$PROJECT_ID" COUNTS_COLLECTION="$COUNTS_COLLECTION" .venv/bin/python scripts/seed.py
