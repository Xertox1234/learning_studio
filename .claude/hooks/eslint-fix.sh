#!/usr/bin/env bash
# PostToolUse hook: after an Edit/Write/MultiEdit of a file under
# frontend/src, run ESLint's autofix on that one file, then report any errors
# that remain so they are fixed before CI's lint step finds them.
#
# - Lint autofix only. Nothing here reformats a file.
# - frontend/src/forum is a copy of upstream code that must stay identical to
#   it, so files there are checked but never fixed.
# - Errors only (--quiet). The .js/.jsx files carry known warnings that are
#   not this hook's business.
# - Exit 2 is advice: the edit has already happened, and the message goes
#   back to Claude. ESLint failing to run at all (exit 2 from ESLint, a
#   missing node_modules) is not reported: the hook fails open.
# - Python has no branch here because the project has no Python linter
#   installed.
#
# Switch off for a session with ESLINT_FIX_DISABLE=1.
set -uo pipefail

[ -z "${ESLINT_FIX_DISABLE:-}" ] || exit 0
command -v jq >/dev/null 2>&1 || exit 0

INPUT=$(cat)
FILE_PATH=$(printf '%s' "$INPUT" | jq -re '.tool_input.file_path' 2>/dev/null) || exit 0
CWD=$(printf '%s' "$INPUT" | jq -r '.cwd // empty' 2>/dev/null)

case "$FILE_PATH" in
  /*) ABS="$FILE_PATH" ;;
  *)  ABS="${CWD:-$PWD}/$FILE_PATH" ;;
esac
[ -f "$ABS" ] || exit 0

case "$ABS" in
  */frontend/src/*.js|*/frontend/src/*.jsx|*/frontend/src/*.ts|*/frontend/src/*.tsx) ;;
  *) exit 0 ;;
esac

# The frontend folder of whichever checkout holds the file (a worktree has its own).
FRONTEND="${ABS%%/frontend/src/*}/frontend"
ESLINT="$FRONTEND/node_modules/.bin/eslint"
[ -x "$ESLINT" ] || exit 0
cd "$FRONTEND" 2>/dev/null || exit 0

case "$ABS" in
  */frontend/src/forum/*) ;;
  *) "$ESLINT" --fix --no-warn-ignored "$ABS" >/dev/null 2>&1 || true ;;
esac

REMAINING=$("$ESLINT" --quiet --no-warn-ignored "$ABS" 2>/dev/null)
STATUS=$?
if [ "$STATUS" -eq 1 ] && [ -n "$REMAINING" ]; then
  printf 'ESLint errors remain in %s (the frontend CI lint step will fail on them):\n%s\n' \
    "${ABS#"${FRONTEND%/frontend}"/}" "$REMAINING" >&2
  exit 2
fi
exit 0
