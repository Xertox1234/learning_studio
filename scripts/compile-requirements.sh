#!/usr/bin/env bash
# Rewrite requirements.txt and requirements-dev.txt from their .in files.
# Run from the repo root inside the project's Python 3.13 environment.
set -euo pipefail

cd "$(dirname "$0")/.."

# Keep shared packages on the versions plant_id_community runs, when that
# checkout sits next to this one. Override with SHARED_LOCK=/path/to/lock.
SHARED_LOCK="${SHARED_LOCK:-../plant_id_community/backend/requirements.txt}"
constraint_args=()
if [ -f "$SHARED_LOCK" ]; then
    # The shared lock holds an editable line that a constraints file may not.
    filtered="$(mktemp "${TMPDIR:-/tmp}/shared-lock.XXXXXX")"
    trap 'rm -f "$filtered"' EXIT
    grep -vE '^(-e|#|[[:space:]])|^$' "$SHARED_LOCK" > "$filtered"
    constraint_args=(-c "$filtered")
    echo "Constraining to $SHARED_LOCK"
fi

python -m piptools compile --quiet --strip-extras --no-header \
    ${constraint_args[@]+"${constraint_args[@]}"} -o requirements.txt requirements.in
python -m piptools compile --quiet --strip-extras --no-header \
    -o requirements-dev.txt requirements-dev.in

# Drop the annotation lines that name the temporary constraints file, so the
# locks do not change from one machine to the next.
for lock in requirements.txt requirements-dev.txt; do
    grep -vE '^    #   -c .*shared-lock\.' "$lock" > "$lock.tmp"
    mv "$lock.tmp" "$lock"
done
