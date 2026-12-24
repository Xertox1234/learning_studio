#!/usr/bin/env bash
# Rewrite requirements.txt and requirements-dev.txt from their .in files.
# Run from the repo root inside the project's Python 3.13 environment. Needs
# pip-tools, curl and the internet.
#
# Shared packages stay on the versions plant_id_community runs: the compile is
# constrained by its lock at the commit requirements.in pins, downloaded each
# time, so the answer is the same on every machine. Set
# SHARED_LOCK=/path/to/lock to use another file instead.
set -euo pipefail

cd "$(dirname "$0")/.."

# "shared-lock." in this name is what the last step of this script looks for.
work="$(mktemp -d "${TMPDIR:-/tmp}/shared-lock.XXXXXX")"
trap 'rm -rf "$work"' EXIT

# Everything that can stop the script before a compile comes first, so that a
# missing lock leaves requirements.txt and requirements-dev.txt as they were.
if [ -n "${SHARED_LOCK:-}" ]; then
    if [ ! -f "$SHARED_LOCK" ]; then
        echo "SHARED_LOCK is not a file: $SHARED_LOCK. No lock was changed." >&2
        exit 2
    fi
    origin="$SHARED_LOCK"
else
    commit="$(sed -nE 's|^wagtail-forum.*/plant_id_community\.git@([0-9a-f]{40})#.*|\1|p' requirements.in)"
    if [ -z "$commit" ]; then
        echo "No plant_id_community commit found in requirements.in. No lock was changed." >&2
        exit 2
    fi
    origin="https://raw.githubusercontent.com/Xertox1234/plant_id_community/$commit/backend/requirements.txt"
    SHARED_LOCK="$work/downloaded.txt"
    if ! curl --fail --silent --show-error --location --retry 3 --output "$SHARED_LOCK" "$origin"; then
        echo "Could not download plant_id_community's lock at the pinned commit:" >&2
        echo "  $origin" >&2
        echo "No lock was changed." >&2
        exit 2
    fi
fi

# The shared lock holds an editable line that a constraints file may not.
constraints="$work/constraints.txt"
if ! grep -vE '^(-e|#|[[:space:]])|^$' "$SHARED_LOCK" > "$constraints"; then
    echo "No package versions found in $origin. No lock was changed." >&2
    exit 2
fi
echo "Constraining to $origin"

python -m piptools compile --quiet --strip-extras --no-header \
    -c "$constraints" -o requirements.txt requirements.in
python -m piptools compile --quiet --strip-extras --no-header \
    -o requirements-dev.txt requirements-dev.in

# Drop the annotation lines that name the temporary constraints file, so the
# locks do not change from one machine to the next.
for lock in requirements.txt requirements-dev.txt; do
    grep -vE '^    #   -c .*shared-lock\.' "$lock" > "$lock.tmp"
    mv "$lock.tmp" "$lock"
done
