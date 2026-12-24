#!/usr/bin/env bash
# Fail if requirements.txt or requirements-dev.txt is not what
# scripts/compile-requirements.sh writes from the .in files. Changes nothing in
# the checkout. Needs pip-tools, curl and the internet. CI runs it; so can you.
#
# The compile is constrained by plant_id_community's lock. This takes that file
# at the commit requirements.in pins, so the answer is the same on every machine
# and does not change when plant_id_community moves on. A compile that used a
# newer sibling checkout, or none, can differ; the failure message prints the
# commands that compile against the pinned lock.
set -euo pipefail

cd "$(dirname "$0")/.."

commit="$(sed -nE 's|^wagtail-forum.*/plant_id_community\.git@([0-9a-f]{40})#.*|\1|p' requirements.in)"
if [ -z "$commit" ]; then
    echo "No plant_id_community commit found in requirements.in." >&2
    exit 2
fi

work="$(mktemp -d "${TMPDIR:-/tmp}/lock-check.XXXXXX")"
trap 'rm -rf "$work"' EXIT

mkdir "$work/scripts"
cp scripts/compile-requirements.sh "$work/scripts/"
cp requirements.in requirements-dev.in requirements.txt requirements-dev.txt "$work/"

url="https://raw.githubusercontent.com/Xertox1234/plant_id_community/$commit/backend/requirements.txt"
curl --fail --silent --show-error --location --retry 3 --output "$work/shared.txt" "$url"

SHARED_LOCK="$work/shared.txt" bash "$work/scripts/compile-requirements.sh"

status=0
for lock in requirements.txt requirements-dev.txt; do
    diff -u "$lock" "$work/$lock" || status=1
done
if [ "$status" -ne 0 ]; then
    echo "The locks do not match the .in files (diff above)." >&2
    echo "Compile against the pinned lock and commit the result:" >&2
    echo "  curl -fsSL -o /tmp/shared-lock.txt $url" >&2
    echo "  SHARED_LOCK=/tmp/shared-lock.txt scripts/compile-requirements.sh" >&2
    exit 1
fi
echo "requirements.txt and requirements-dev.txt match their .in files."
