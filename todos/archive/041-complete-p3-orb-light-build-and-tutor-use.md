---
status: complete
priority: p3
issue_id: "041"
tags: [tutor, 3d, orb, three-js, blender, avatars]
dependencies: []
---

# Multiple tutors, with Orb as a selectable tutor

## Checked 2026-12-13

Closed. PRs #155 (tutor picker) and #156 (Orb raw build) are merged, and a fourth tutor, Shard, was added in PR #158. Lip sync is todo 044. The optional item, writing the tutor contract down in one place, is now todo 045.

The owner decided on 2026-12-12 that Learning Studio will have several selectable tutors. Orb is one of them, next to the robot and Floater.

## Status (checked 2026-12-12)

Almost everything here is done. The todo can be closed (renamed `041-complete-...`) once PRs #155 and #156 are merged.

| Item | Status |
|---|---|
| A registry of tutors, each with a clip map and camera views | Done on main: `frontend/src/components/tutor/characters.ts` (`robot`, `floater`, `orb`). `characters.test.ts` checks each model. |
| Orb meets the contract: the seven standard clips, a `FaceScreen` visor and `orb.layout.json` | Done on main (PR #151). Orb v3 from tripo-models: 25,946 triangles, clips under the standard names, extras mapped (`no`, `cheer`, `spin` and `boost` to `orb_*`). |
| No meshopt (the site's CSP blocks WebAssembly) | Done on main (`ba9df7f`). `orb.glb` ships uncompressed (about 0.9 MB), and `characters.test.ts` fails any tutor model that requires meshopt. |
| Tutor picker, saved per user | Open: PR #155 (`feat/tutor-picker`). |
| A rebuild can't overwrite the light Orb | Open: PR #156 (`chore/orb-build-raw`). `export_glb()` writes `orb_raw.glb`. `tripo-models/characters/orb/work/rebuild_from_build.sh` reduces it and adds the FaceScreen and clips. |
| Lip sync | Moved to todo 044 (HeadAudio, branch `feat/headaudio-lipsync`). |

## Left to do

- [ ] Review and merge PR #155 (tutor picker).
- [ ] Review and merge PR #156 (Orb raw build).
- [ ] Optional: write the tutor contract down in one place (the seven clips or a clip map, `FaceScreen` plus a layout, no meshopt, the size budget), so that new characters from tripo-models are checked against it. Today it lives in `characters.ts`, `characters.test.ts` and tripo-models' `CLAUDE.md`.

## Notes for new tutor characters

- Export from tripo-models without meshopt for the app. The workshop's `optimize.sh` defaults to meshopt, and its `--plain` mode is for the app.
- Keep the face UVs. glTF Transform drops vertex attributes that no texture uses unless it runs with `--prune-attributes false`.
