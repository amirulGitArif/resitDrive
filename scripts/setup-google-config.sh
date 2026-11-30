#!/usr/bin/env bash
# Creates the git-ignored Google config file from the example, and ignores it in git.
set -euo pipefail

CFG=src/app/config/google.local.ts
EXAMPLE=src/app/config/google.local.example.ts

if [ ! -f "$CFG" ]; then
  cp "$EXAMPLE" "$CFG"
  echo "Created $CFG - edit it and paste your client IDs."
else
  echo "$CFG already exists - left untouched."
fi

if ! grep -qs "google.local.ts" .gitignore; then
  printf '\n# Local Google OAuth client IDs\nsrc/app/config/google.local.ts\n' >> .gitignore
  echo "Added $CFG to .gitignore"
fi
