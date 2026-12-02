#!/usr/bin/env bash
# Stop hook. If source files changed since the last passing run, block the end
# of the turn while `pnpm run typecheck` or `pnpm run test` fails. It gives up
# after 3 blocked attempts in a row, so the human can take over. The human
# (never Claude) can pause it by creating .claude/state/allow-red.
set -uo pipefail

root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
cd "$root" || exit 0
[[ -f package.json && -d node_modules ]] || exit 0

state="$root/.claude/state"
mkdir -p "$state"
[[ -f "$state/allow-red" ]] && exit 0

session="$(jq -r '.session_id // "default"' 2>/dev/null || echo default)"
session="${session//[^A-Za-z0-9_-]/_}"
pass="$state/stop-gate.pass"
counter="$state/stop-gate.$session"

if [[ -f "$pass" ]]; then
  changed="$(find . \( -name node_modules -o -name .git -o -name .claude -o -name dist \
      -o -name .wrangler -o -name playwright-report -o -name test-results \
      -o -path ./apps/web/public/ocr \) -prune -o \
    -type f \( -name '*.ts' -o -name '*.mts' -o -name '*.js' -o -name '*.mjs' \
      -o -name '*.svelte' -o -name '*.json' -o -name '*.jsonc' -o -name '*.sql' \) \
    -newer "$pass" -print -quit)"
  [[ -z "$changed" ]] && exit 0
fi

touch "$pass.next"
if out="$( { pnpm run typecheck && pnpm run test ; } 2>&1 )"; then
  mv -f "$pass.next" "$pass"
  rm -f "$counter"
  exit 0
fi
rm -f "$pass.next"

attempts=$(( $(cat "$counter" 2>/dev/null || echo 0) + 1 ))
if (( attempts >= 3 )); then
  rm -f "$counter"
  exit 0
fi
echo "$attempts" > "$counter"
printf 'typecheck or unit tests failed (attempt %d of 3). Fix this before finishing:\n%s\n' \
  "$attempts" "$(printf '%s\n' "$out" | tail -n 60)" >&2
exit 2
