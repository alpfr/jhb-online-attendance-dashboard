#!/usr/bin/env bash
# Let the people in ACCESS_MEMBERS open the app. Run again whenever the list changes.
# Removing someone: see docs/OPERATIONS.md.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"

for member in $ACCESS_MEMBERS; do
  say "Granting access to $member"
  gcloud beta iap web add-iam-policy-binding \
    --project "$PROJECT_ID" --region "$REGION" \
    --resource-type cloud-run --service "$SERVICE" \
    --member "$member" --role roles/iap.httpsResourceAccessor >/dev/null
done

say "Who can open the app now"
gcloud beta iap web get-iam-policy --project "$PROJECT_ID" --region "$REGION" \
  --resource-type cloud-run --service "$SERVICE"
