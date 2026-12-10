#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 3 || -z ${HOLM_EDITOR_IDS+x} ]]; then
  echo 'Usage: HOLM_EDITOR_IDS=<existing-allowlist> bash scripts/redeploy.sh <peer> <host> <app-id>' >&2
  echo 'Set HOLM_EDITOR_IDS explicitly (empty for app-admin-only).' >&2
  exit 2
fi
cd -- "$(dirname -- "$0")/.."
peer="@$1"
host="$2"
app_id="$3"
actual_id=$(holm "$peer" app info "$host" --format json | node --input-type=module -e '
  import { readFileSync } from "node:fs";
  const result = JSON.parse(readFileSync(0, "utf8"));
  if (result.ok) console.log(result.data.app.id);
')
if [[ "$actual_id" != "$app_id" ]]; then
  echo "Refusing to replace $host: expected $app_id, found ${actual_id:-no app}." >&2
  exit 1
fi

npm test
npm run build
node scripts/stage.mjs
holm app identity generate .deploy
holm app validate .deploy --spec-v1
holm "$peer" app deploy .deploy --spec-v1 --host "$host" --force
