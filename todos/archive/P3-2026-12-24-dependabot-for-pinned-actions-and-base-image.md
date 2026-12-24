---
title: "Nothing proposes updates for pinned actions and the runner's base image"
status: done
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [ci, security]
---

# Nothing proposes updates for pinned actions and the runner's base image

## Summary

GitHub Actions are pinned to commits and the code runner's base image to a digest, so security fixes now arrive only when someone thinks of it.

## Background

There is no `.github/dependabot.yml`. The pinned actions include `claude-code-action`, which receives a token. `docker/python-executor/Dockerfile` names its Python image by digest.

## Acceptance Criteria

- [x] `.github/dependabot.yml` covers `github-actions` for the workflows and `docker` for `docker/python-executor`, on a monthly schedule
- [x] Updates are grouped, so that a month brings at most one pull request for actions and one for the image
- [x] The file passes the pre-commit hooks
- [x] The pull request says that updating the runner's base image changes its tag, so `docker/python-executor/build.sh` must be run after merging

## Implementation Notes

Check the current options in GitHub's Dependabot documentation before writing the file. A pull request that edits a workflow makes the automated Claude review skip itself with a green check, so say in the description that those need a look by hand. Python and npm packages are left out on purpose: `requirements.in` is compiled against `plant_id_community`'s lock.

## Scope Contract

- **Files in scope:** `.github/dependabot.yml`
- No workflow changes and no auto-merge

## Dependencies

- `todos/P3-2026-12-16-ci-and-test-hardening.md`
- `todos/P2-2026-12-16-executor-image-refresh.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
- Done. The docker entry also ignores new minor and major versions of `python`: the registry already has 3.15, and Dependabot offers only the newest version it is allowed, so without the rule the 3.13 fixes would never be offered.
