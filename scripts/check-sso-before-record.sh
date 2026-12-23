#!/usr/bin/env bash
# check-sso-before-record.sh
# Run this before ANY Playwright recording against a Vercel preview.
# Aborts with exit code 1 if Deployment Protection is not enabled.
# Usage: bash scripts/check-sso-before-record.sh

set -euo pipefail

TOKEN=$(python3 -c "
import re
with open('/Users/trevoradmin/Library/Application Support/com.vercel.cli/auth.json', 'rb') as f:
    raw = f.read()
m = re.search(rb'\"token\"\s*:\s*\"([^\"]+)\"', raw)
print(m.group(1).decode())
")

PROJECT_ID="prj_5YLvXmGA2K6YqJTGAS9jRsh5iMsH"

SSO=$(curl -s "https://api.vercel.com/v9/projects/$PROJECT_ID" \
  -H "Authorization: Bearer $TOKEN" | python3 -c "
import sys, json
d = json.load(sys.stdin)
sso = d.get('ssoProtection')
print('PRESENT' if sso else 'ABSENT')
print(str(sso))
")

STATUS=$(echo "$SSO" | head -1)
VALUE=$(echo "$SSO" | tail -1)

if [ "$STATUS" = "ABSENT" ]; then
  echo ""
  echo "ABORT: Vercel Deployment Protection is OFF (ssoProtection: null)."
  echo "Do NOT run recording scripts with protection disabled."
  echo "Re-enable protection first, then find the correct bypass approach."
  echo ""
  exit 1
fi

echo "OK: Deployment Protection is ON ($VALUE)"
exit 0
