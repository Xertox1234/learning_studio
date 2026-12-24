#!/usr/bin/env bash
# Fail if requirements.txt or requirements-dev.txt is not what
# scripts/compile-requirements.sh writes from the .in files. Changes nothing in
# the checkout. Needs pip-tools, curl and the internet. CI runs it; so can you.
#
# It runs that script on a copy, without SHARED_LOCK, so the compile is
# constrained by plant_id_community's lock at the commit requirements.in pins.
set -euo pipefail

cd "$(dirname "$0")/.."

work="$(mktemp -d "${TMPDIR:-/tmp}/lock-check.XXXXXX")"
trap 'rm -rf "$work"' EXIT

mkdir "$work/scripts"
cp scripts/compile-requirements.sh "$work/scripts/"
cp requirements.in requirements-dev.in requirements.txt requirements-dev.txt "$work/"

env -u SHARED_LOCK bash "$work/scripts/compile-requirements.sh"

status=0
for lock in requirements.txt requirements-dev.txt; do
    diff -u "$lock" "$work/$lock" || status=1
done
if [ "$status" -ne 0 ]; then
    echo "The locks do not match the .in files (diff above)." >&2
    echo "Run scripts/compile-requirements.sh without SHARED_LOCK and commit the result." >&2
    exit 1
fi
echo "requirements.txt and requirements-dev.txt match their .in files."
