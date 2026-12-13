#!/usr/bin/env bash
# todo-worktree-setup.sh: make a git worktree under .claude/worktrees/ able to
# run this project's checks. Run it once from the worktree's root.
#
# A fresh worktree has no .venv, no .env and no frontend/node_modules. This
# script copies none of them:
#   - Python: use the main checkout's interpreter by its full path (printed
#     below as PYTHON). manage.py still imports the worktree's code, because
#     Python puts the script's own folder first on its path.
#   - .env: python-decouple looks in the settings folder and then in each
#     parent, so a worktree nested inside the main checkout finds the main
#     checkout's .env by itself. This script only checks that it will.
#   - frontend/node_modules: linked to the main checkout's copy. If the todo
#     changes frontend/package.json, remove the link and run `npm ci` instead.
#
# Prints MAIN_CHECKOUT=, PYTHON= and PRE_COMMIT= lines for later commands.
# Exit 1 means something a check needs is missing; the message says what.
set -uo pipefail

TOP="$(git rev-parse --show-toplevel)" || { echo "not inside a git checkout"; exit 1; }
COMMON="$(git rev-parse --path-format=absolute --git-common-dir)" || exit 1
MAIN="$(dirname "$COMMON")"

if [ "$TOP" = "$MAIN" ]; then
  echo "this is the main checkout, not a worktree: nothing to set up"
  exit 1
fi

rc=0
echo "MAIN_CHECKOUT=$MAIN"

if [ -x "$MAIN/.venv/bin/python" ]; then
  echo "PYTHON=$MAIN/.venv/bin/python"
else
  echo "MISSING: $MAIN/.venv/bin/python (create the virtualenv in the main checkout; see CLAUDE.md)"
  rc=1
fi

if command -v pre-commit >/dev/null 2>&1; then
  echo "PRE_COMMIT=$(command -v pre-commit)"
elif [ -x "$MAIN/.venv/bin/pre-commit" ]; then
  echo "PRE_COMMIT=$MAIN/.venv/bin/pre-commit"
else
  echo "MISSING: pre-commit (not on PATH and not in the main checkout's .venv)"
  rc=1
fi

case "$TOP/" in
  "$MAIN"/*)
    if [ -f "$MAIN/.env" ]; then
      echo "ENV=found by walking up to $MAIN/.env"
    else
      echo "MISSING: $MAIN/.env (settings refuse to start without SECRET_KEY)"
      rc=1
    fi ;;
  *)
    echo "MISSING: .env (this worktree is not inside the main checkout, so settings will not find it)"
    rc=1 ;;
esac

if [ -e "$TOP/frontend/node_modules" ]; then
  echo "NODE_MODULES=already present"
elif [ -d "$MAIN/frontend/node_modules" ]; then
  ln -s "$MAIN/frontend/node_modules" "$TOP/frontend/node_modules" \
    && echo "NODE_MODULES=linked to $MAIN/frontend/node_modules" \
    || { echo "MISSING: could not link frontend/node_modules"; rc=1; }
else
  echo "MISSING: $MAIN/frontend/node_modules (run npm ci in the main checkout's frontend/)"
  rc=1
fi

exit "$rc"
