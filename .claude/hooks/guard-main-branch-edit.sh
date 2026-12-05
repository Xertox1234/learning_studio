#!/usr/bin/env bash
# PreToolUse hook: refuse Edit/Write/MultiEdit on a tracked or new file while
# its checkout is on main. Work here goes on a feature branch and through a
# pull request, so this stops the mistake before the first edit.
#
# The branch is read from the checkout that holds the file, not from the
# session's working directory, so a file in a worktree on its own branch is
# allowed while the main checkout sits on main.
#
# Allowed without a word (exit 0):
#   - SKIP_MAIN_BRANCH_GUARD is set          the user's opt-out
#   - the file is outside any git checkout   notes, memory files, the scratchpad
#   - the file is git-ignored                .env, .claude/settings.local.json
#   - jq is missing, or anything fails       the guard fails open
set -uo pipefail

[ -z "${SKIP_MAIN_BRANCH_GUARD:-}" ] || exit 0
command -v jq >/dev/null 2>&1 || exit 0

INPUT=$(cat)
FILE_PATH=$(printf '%s' "$INPUT" | jq -re '.tool_input.file_path' 2>/dev/null) || exit 0
CWD=$(printf '%s' "$INPUT" | jq -r '.cwd // empty' 2>/dev/null)

case "$FILE_PATH" in
  /*) ABS="$FILE_PATH" ;;
  *)  ABS="${CWD:-$PWD}/$FILE_PATH" ;;
esac

# A new file may sit in a folder that does not exist yet: use the nearest one that does.
DIR=$(dirname -- "$ABS")
while [ ! -d "$DIR" ] && [ "$DIR" != "/" ]; do
  DIR=$(dirname -- "$DIR")
done
cd "$DIR" 2>/dev/null || exit 0

[ "$(git branch --show-current 2>/dev/null)" = "main" ] || exit 0
git check-ignore -q -- "$ABS" 2>/dev/null && exit 0

REASON="This checkout is on main. Create a feature branch first (git switch -c <name>): changes here go through a pull request. If the user wants this edit on main, they can set SKIP_MAIN_BRANCH_GUARD=1."

jq -n --arg r "$REASON" \
  '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":$r}}'
exit 0
