---
paths:
  - "frontend/src/components/tutor/**"
  - "frontend/src/assets/tutor/**"
---

# Tutor characters: what a new one must meet

Five characters exist (`robot`, `floater`, `orb`, `shard`, `joe`). A new one is a model file in `frontend/src/assets/tutor/`, an entry in `CHARACTERS` and `CHARACTER_SPECS` (`frontend/src/components/tutor/characters.ts`), a kit in `KITS` (`avatarScene.ts`) and a portrait in `PORTRAITS` (`portraits.ts`). Each point below names what makes it true; `npm test` and `npm run type-check` in `frontend/` check the ones a test or a type covers.

## Clips

- **The seven standard clips, or a clip map to them.** The standard names are `idle` plus the six robot gestures `wave`, `think`, `point`, `nod`, `happy_hop`, `turn_point_up` (type `Clip` in `avatarMachine.ts`). A character does not need clips with those names: `CharacterSpec.clips` maps `idle` and every gesture any character has (`AnyGesture`, which adds Floater's `no`, `cheer`, `spin`, `boost`) to a clip in its file. The type `Record<'idle' | AnyGesture, string>` makes `tsc` fail a spec that leaves one out. A gesture with no clip of its own borrows its nearest one (every character but Orb does this).
- **Every mapped clip is in the model file.** `characters.test.ts`, "names only clips its model file has", reads the clip names out of the `.glb` (the test's `MODEL_FILES` needs the new file added). A missing name would make the gesture do nothing, without an error.
- **`gestures` lists the gestures with a clip of their own**: each maps to a different clip and none to the idle clip ("has a clip of its own for each of its gestures"). Only the idle clip loops ("repeats only its resting clip", `clipLoops`).

## Face

- **A material named `FaceScreen`.** `avatarScene.ts` paints the face canvas onto every `MeshStandardMaterial` with that exact name, as its emissive map. No test checks it: a model without one loads with no face.
- **A `<name>.layout.json` beside the model**, imported in `avatarScene.ts` and passed to `createFaceScreen`. `tsc` checks its fields against `ScreenLayout` in `faceScreen.ts`: `uvAspect`, `eyeU`, `eyeV`, `eyeRadiusV`, all fractions of the face's UV rectangle. A pixel-art face like Floater's goes to `createFloaterFace` instead, whose `FloaterLayout` (`floaterFace.ts`) also needs `screenColor` and `faceColor`. Its numbers come from the model's face UVs; no test checks they match.

- **Alto's face is different: `createLivingFace` (`livingFace.ts`).** Round eyes that stay on the learner while the head turns part of the way, for a model with a bone named `head`. When a lesson has him look at something, the pointer included, the head turns too, and the upper body a little if there is a bone named `spine`. It paints only the expressions in `MOODS`, which must cover `EMOTIONS` in `apps/api/services/tutor.py`; any other goes to `createFaceScreen`. The eye limits (`EDGE`, `CURVE`, `HEAD_MOST`) were measured on his visor and keep an eye from sliding off it: another model needs its own. When a lesson pauses him he first finishes a blink and looks back, within `faceSettleSeconds`.
- **A mouth is optional: bones named `jaw`, `mouth.L` and `mouth.R` (`mouth.ts`).** Alto and Joe have them, checked by "has the bones that move his head and his mouth". A model without them has no mouth and no error. No clip may move these bones: the mouth sets them on every frame.

## Model file

- **No meshopt compression.** The loader has no `MeshoptDecoder`, because it compiles WebAssembly and the site's `script-src` blocks that. "needs no meshopt decoder" in `characters.test.ts` fails a model whose `extensionsRequired` lists `EXT_meshopt_compression`.
- **Textures in files of their own, not inside the `.glb`.** The loader would read an embedded picture through `fetch()` on a `blob:` address, which the site's `connect-src` blocks. "keeps its textures in files beside the model, not inside it" checks that each image has a plain `uri`, no `bufferView`, a file of that name in `assets/tutor/`, and an entry for it in the kit's `modelTextures` in `avatarScene.ts`.
- **Size.** No test or build step checks a model's size, so there is no enforced budget. The five shipped models are 0.7 to 0.9 MB each.

## Exporting from the character workshop

Models come from the separate tripo-models workshop. Two export notes from todo 041 (`todos/archive/041-complete-p3-orb-light-build-and-tutor-use.md`), neither checked in this repository except as stated:

- Export with the workshop's `--plain` mode. Its `optimize.sh` uses meshopt by default; the meshopt test above catches a model exported without `--plain`.
- Run glTF Transform with `--prune-attributes false`, or it drops the face UVs, which no texture uses. Nothing here catches that: the face would be drawn wrong or not at all.

## The spec's other fields

- `name` is unique and at most 12 characters, for the picker ("gives each tutor a short name for the picker").
- `views` gives a camera for both framings, `full` and `bust` (type `Record<Framing, CameraView>`); the numbers are set by eye.
- `settleSeconds` is 0 for a character that stops as it stands. Only Floater and Joe ease to rest, in under a second ("holding still").
- `celebration` (optional) is the gesture for a right answer in a lesson, if not `happy_hop`; Joe's is `cheer`. `wideGestures` (optional) lists gestures whose hands leave the `bust` view lessons use: the camera eases to the `full` view while one plays.
