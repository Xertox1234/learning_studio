---
status: pending
priority: p3
issue_id: "045"
tags: [tutor, 3d, docs, avatars]
dependencies: []
---

# Write the tutor character contract down in one place

## Problem Statement

A new tutor character has to meet a set of rules before the app can show it, and those rules are spread over three places: `frontend/src/components/tutor/characters.ts` (the registry: clip map, camera views), `characters.test.ts` (which fails a model that needs meshopt or lacks its clips) and the `CLAUDE.md` of the separate tripo-models workshop. Four characters exist (Robot, Floater, Orb, Shard), so the rules are known; nobody new to the code can read them in one sitting.

**Category**: Documentation
**Severity**: Low (P3). The tests already stop a bad model.

Split from todo 041 on 2026-12-13, where it was the one optional item left.

## Proposed Solution

One short section, in a `.claude/rules/` file scoped to `frontend/src/components/tutor/` so it loads when that code is read. State only what the code enforces, and name the test that enforces each point:

- the seven standard clips, or a clip map to them;
- a `FaceScreen` mesh plus a `<name>.layout.json`;
- no meshopt compression (the site's CSP blocks WebAssembly);
- the size budget;
- the two export notes from todo 041: use the workshop's `--plain` mode, and keep face UVs with `--prune-attributes false`.

Read `characters.ts` and `characters.test.ts` first and copy the numbers from them; do not write a number the tests do not check.

## Acceptance Criteria

- [ ] The rule file exists, is scoped by path, and every statement in it points at the code or test that makes it true.
- [ ] `CLAUDE.md`'s "Path-specific rules" list names the new file.
