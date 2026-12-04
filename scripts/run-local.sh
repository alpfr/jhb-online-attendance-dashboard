#!/usr/bin/env bash
# Run the app on this computer with a JSON file for data. No Google Cloud needed.
# Open http://localhost:8080. You are signed in as an admin.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
python3 -m venv .venv
.venv/bin/pip install --quiet -r requirements-dev.txt
export LOCAL_DATA_FILE=.local/counts.json DEV_USER=dev@example.org ADMIN_EMAILS=dev@example.org
[[ -f .local/counts.json ]] || .venv/bin/python scripts/seed.py
exec .venv/bin/uvicorn app.main:app --reload --port 8080
