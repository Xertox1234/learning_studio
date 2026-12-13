---
title: "Lip sync for the tutors with HeadAudio"
status: blocked
priority: low
created: 2026-12-12
updated: 2026-12-13
labels: [tutor, voice, lip-sync, audio]
legacy_id: "044"
blocked_reason: "Needs a voice source, which is the owner's call. A feature, not a sweep item"
human_led: true
---

# Lip sync for the tutors with HeadAudio

## Checked 2026-12-13

Still open, and a feature, not a sweep item. It is blocked on step 1: no frontend code plays tutor speech (no `AudioContext`, no `<audio>`), and there is no text-to-speech source chosen. Choosing one is the owner's call (which voice service, what it costs per reply, whether it is part of the paid AI tutor). There are four tutors now (Robot, Floater, Orb, Shard); all go through `faceScreen.ts`, so step 4 still covers them all.

## Context

- The owner asked for HeadAudio to be installed on 2026-12-12.
- `@met4citizen/headaudio` ^1.1.0 (MIT, no dependencies) is in `frontend/package.json` on `main` (PR #157, merged). Nothing imports it yet.
- HeadAudio is an AudioWorklet that listens to any speech audio node and reports Oculus visemes (`viseme_aa`, `viseme_O`, `viseme_PP`, ... `viseme_sil`) with values from 0 to 1 in real time. It needs no transcript and no server.
- Source: https://github.com/met4citizen/HeadAudio. Files: `dist/headaudio.min.mjs`, `dist/headworklet.min.mjs` and the model `dist/model-en-mixed.bin`.

## What exists in the app

- `avatarScene.ts` has `setSpeaking(level)` (0 to 1), which pulses the face screen's glow. Every tutor's face goes through `faceScreen.ts` and `faces.ts` (`speaking` is also an expression).
- No frontend code plays tutor speech audio yet (no `AudioContext` or `<audio>`). Voice output must exist first, or be added as part of this work.

## Proposed work

1. **Voice audio path.** Play the tutor's TTS through one shared `AudioContext`: source, then gain, then destination.
2. **Register the worklet:** `await ctx.audioWorklet.addModule(workletUrl)`. Import the worklet and the model with Vite `?url` so they are served from our own origin. The site's CSP blocks WebAssembly, but HeadAudio is plain JS. Check that `script-src` or `worker-src` allows a same-origin worklet module, in development and production.
3. **Create the node:** `new HeadAudio(ctx, { visemeMinMs: 120, parameterData: { vadGateActiveDb: -40, vadGateInactiveDb: -60 } })`, then `await node.loadModel(modelUrl)`, and connect the speech gain node to it. Optionally add a 0.1 s `DelayNode` on the audible path to make up for HeadAudio's latency.
4. **Drive the face.** Call `node.update(deltaMs)` from the avatar's animation loop, and in `onvalue(key, value)`:
   - first, feed the loudness of the strongest non-`sil` viseme into `setSpeaking(level)`, which works for every tutor today;
   - then, optionally, add a mouth to the face-screen drawing that changes shape by viseme group (open vowels, rounded O/U, closed PP, and so on). That would make the robot, Floater and Orb all lip-sync the same way through their `FaceScreen`.
5. **Types.** The package ships no `.d.ts`, so add a small module declaration.
6. **Reduced motion.** With reduced motion, or the still portrait mode, skip lip sync.

## Acceptance criteria

- [ ] When the tutor speaks, the face reacts in time with the audio and rests in silence.
- [ ] It works in Chrome, Safari and Firefox, and under the production CSP.
- [ ] No errors when audio is blocked before the first user gesture (resume the AudioContext on interaction).
- [ ] Tests cover the viseme-to-face mapping, with no audio needed.
