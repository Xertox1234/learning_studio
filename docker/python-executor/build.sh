#!/bin/sh
# Build the image that runs learners' code, tagged with a hash of what goes
# into it. The app computes the same tag (DockerCodeExecutor.image_reference)
# and answers 503 when that image is missing, so run this on the Docker host
# at first setup and on every deploy, before the app starts. When nothing
# changed, the image is already there and this ends at once.
#
#   build.sh               build the image if it is missing
#   build.sh --print-tag   print the full image name and build nothing
set -eu
cd "$(dirname "$0")"

if command -v sha256sum >/dev/null 2>&1; then
    hash=$(cat Dockerfile execute_code.py | sha256sum | cut -c1-12)
else
    hash=$(cat Dockerfile execute_code.py | shasum -a 256 | cut -c1-12)
fi
image="python-learning-studio-executor:${hash}"

case "${1:-}" in
    --print-tag)
        echo "$image"
        exit 0
        ;;
    "") ;;
    *)
        echo "usage: $0 [--print-tag]" >&2
        exit 2
        ;;
esac

if docker image inspect "$image" >/dev/null 2>&1; then
    echo "$image is already built."
else
    docker build --tag "$image" .
    echo "Built $image."
fi
