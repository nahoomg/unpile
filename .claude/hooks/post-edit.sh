#!/usr/bin/env bash
# PostToolUse hook for Edit and Write. Formats the edited file with Prettier,
# then lints TypeScript, JavaScript and Svelte files with ESLint. Exit 2 shows
# the problems to Claude; exit 0 reports nothing.
set -euo pipefail

command -v jq >/dev/null 2>&1 || exit 0
file="$(jq -r '.tool_input.file_path // empty' 2>/dev/null || true)"

root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
[[ -n "$file" && -f "$file" && "$file" == "$root"/* ]] || exit 0
case "$file" in
  */node_modules/* | */dist/* | */.wrangler/* | */public/ocr/* | "$root"/fixtures/*) exit 0 ;;
esac
case "$file" in
  *.ts | *.mts | *.js | *.mjs | *.svelte | *.json | *.jsonc | *.css | *.html | *.yml | *.yaml) ;;
  *) exit 0 ;;
esac
cd "$root"
bin="$root/node_modules/.bin"
[[ -x "$bin/prettier" ]] || exit 0

# Prettier also catches syntax errors.
if ! out="$("$bin/prettier" --write --log-level warn "$file" 2>&1)"; then
  printf 'prettier could not format %s:\n%s\n' "${file#"$root"/}" \
    "$(printf '%s\n' "$out" | tail -n 30)" >&2
  exit 2
fi

case "$file" in
  *.ts | *.mts | *.js | *.mjs | *.svelte) ;;
  *) exit 0 ;;
esac
[[ -x "$bin/eslint" ]] || exit 0
mkdir -p "$root/.claude/state"
if ! out="$("$bin/eslint" --max-warnings 0 --no-warn-ignored --cache \
  --cache-location "$root/.claude/state/eslintcache" "$file" 2>&1)"; then
  printf 'eslint reported problems in %s:\n%s\n' "${file#"$root"/}" \
    "$(printf '%s\n' "$out" | tail -n 40)" >&2
  exit 2
fi
exit 0
