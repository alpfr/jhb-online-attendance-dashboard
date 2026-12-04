# Shared by the scripts: load config and stop on anything missing.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
if [[ ! -f "$HERE/config.env" ]]; then
  echo "Missing scripts/config.env. Copy scripts/config.env.example to scripts/config.env and fill it in." >&2
  exit 1
fi
# shellcheck disable=SC1091
source "$HERE/config.env"
for v in PROJECT_ID REGION FIRESTORE_LOCATION SERVICE SERVICE_ACCOUNT_NAME COUNTS_COLLECTION ADMIN_EMAILS ACCESS_MEMBERS; do
  if [[ -z "${!v:-}" ]]; then echo "Set $v in scripts/config.env" >&2; exit 1; fi
done
SERVICE_ACCOUNT="${SERVICE_ACCOUNT_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
say() { printf '\n== %s\n' "$*"; }
