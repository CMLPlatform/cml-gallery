#!/usr/bin/env bash
# Deletes the Workers Preview pr-$PR of the Worker in wrangler.json, if it exists.
# Needs PR, CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, and the locked wrangler.
set -euo pipefail

# A PR that was never previewed (a draft throughout, or opened before the
# secrets) has nothing to delete, and wrangler does not print the API's 404.
worker=$(jq -r .name wrangler.json)
api="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/workers/$worker/previews/pr-$PR"
# The token goes in on stdin, not in curl's arguments.
status=$(printf 'Authorization: Bearer %s\n' "$CLOUDFLARE_API_TOKEN" |
  curl -sS -o /dev/null -w '%{http_code}' -H @- "$api")
case "$status" in
404)
  echo "::notice::No preview pr-$PR to retire."
  exit 0
  ;;
200) ;;
*)
  echo "::error::Checking preview pr-$PR returned HTTP $status."
  exit 1
  ;;
esac
pnpm exec wrangler preview delete --name "pr-$PR" --skip-confirmation
echo "Retired preview pr-$PR" >>"${GITHUB_STEP_SUMMARY:-/dev/null}"
