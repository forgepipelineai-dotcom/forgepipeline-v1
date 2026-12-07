#!/bin/bash
# Usage: ./send-via-resend.sh <to> <subject> <html-file>
# Requires: RESEND_API_KEY env var (set via: export RESEND_API_KEY=re_...)
TO="$1"
SUBJECT="$2"
HTML_FILE="$3"

if [ -z "$RESEND_API_KEY" ]; then
  echo "Error: RESEND_API_KEY env var not set"
  exit 1
fi

curl -s -X POST "https://api.resend.com/emails" \
  -H "Authorization: Bearer $RESEND_API_KEY" \
  -H "Content-Type: application/json" \
  -d "{
    \"from\": \"ForgePipeline AI <support@forgepipelineai.com>\",
    \"to\": [\"$TO\"],
    \"subject\": \"$SUBJECT\",
    \"html\": $(python3 -c "import sys,json; print(json.dumps(open('$HTML_FILE').read()))")
  }"
