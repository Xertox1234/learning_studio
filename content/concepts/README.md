# Concept lessons

The sources of the explainers that play as concept cards in lessons. There is one folder per lesson,
named by its slug. Design: `docs/superpowers/specs/2026-12-20-concept-cards-design.md`.

The lessons are built with [Visualize](https://github.com/Aaryan1524/Visualize) (MIT), an agent skill that
writes a single offline HTML page from a tested model, a scene, steps and pinned evidence. Visualize is
not a dependency of this repo: these folders are its inputs. The built HTML is uploaded in Wagtail and
not kept in git.

## What a lesson folder holds

| File | What it is |
|---|---|
| `model.mjs` | The pure `simModel(params, variant)` that drives the picture, the readouts and the try-it check |
| `model.test.mjs` | Its tests: every value checked against real behaviour (for Python, real CPython output) |
| `scene.mjs` | How the model is drawn. `python-names` uses Visualize's ready-made 2D parts (Engine C); `html-layers` and `picture-tag` draw their own 3D scenes with three.js |
| `build.mjs` | Steps, narration, callouts, presets, controls and the try-it question |
| `pages.mjs` | Only in `picture-tag`: everything drawn flat, that is the pages, the emails, the glowing tags and the pictures |
| `look.css`, `*.woff2` | In the two HTML lessons: their own styling for the player and the app's two fonts (Instrument Sans and JetBrains Mono, both under the SIL Open Font License). `build.mjs` puts them last in the page's head |
| `cues.mjs`, `cues.json`, `align.mjs` | In the two HTML lessons: what lights up or lifts on which spoken word, the measured time of each word, and the script that measures them |
| `evidence.json` | Sources, claims, the coverage map and reference cases |
| `.sources/*.txt` | Text snapshots of the cited pages. Each is pinned in `evidence.json` by the SHA-256 of its whitespace-normalised text, which the skill's `--hash` prints. A plain `shasum` of the file differs. In `picture-tag` they are the quoted passages, cut from the original documents, not whole pages. |

`voice.json` (the Kokoro narration, about 1 MB) is generated and not kept.

## Making or changing a lesson

The build runs Visualize's own code, so run it only in the sandbox boxes, never on the laptop. Keep a
Visualize clone on U34Bolt (the test one is `/Volumes/U34Bolt/learning_studio/tmp/visualize`, with its
packages in the Docker volume `sandbox-deps-visualize`). Copy the lesson folder to
`examples/studio/<slug>/` in the clone, then:

1. **Tests and evidence**, offline:
   `sandbox-run --keep-deps visualize --dir <clone> -- sh -c 'node --test examples/studio/<slug>/model.test.mjs && node examples/studio/<slug>/build.mjs --no-voice --out /out/<slug>.html && node scripts/evidence-sources.mjs /out/<slug>.html --sources examples/studio/<slug>/.sources'`
2. **Narration** needs the internet once, to download the Kokoro model:
   `sandbox-net --keep-deps visualize --memory 4g --dir <clone> -- node scripts/studio-voice.mjs --from-html /out/<slug>.html --out /out/voice.json`. `picture-tag` adds `--speed 0.88`: the owner picked the slower voice.
   On Linux it writes WAV, so re-encode the clips to AAC before the final build, or the page is about
   six times larger.
   If the lesson has `cues.mjs`, measure the words again after every new recording: put `voice.json` in the lesson
   folder and run `node align.mjs <whisper model>` on the Mac (it needs ffmpeg and whisper-cli; a model is in
   `/Volumes/U34Bolt/_shared/caches/whisper/`). The build stops if a cue's word is no longer in the script, but it
   cannot tell that the times are old.
3. **Final build** with the voice in place: `node examples/studio/<slug>/build.mjs --out /out/<slug>.html`.
4. **Browser check.** The skill's `check-studio.mjs` needs Chrome, which the box does not have. Open the
   built page in Chrome with Playwright and check:
   - every step's state;
   - that there are no page errors;
   - light and dark;
   - that going back from the last step resets the preset.
5. **Two independent reviews** are required: a concept and evidence auditor that reads the files, and a
   visual reviewer that sees only screenshots. On the first lesson they found three teaching errors that
   every automated check passed.
6. **Upload.** In Wagtail go to *Snippets → Concept lessons*. Give the lesson a title and slug, and
   upload the built HTML (at most 5 MB). The transcript is read from the file. Then add a *Concept card*
   block to the lesson's content.

## Writing rules that the first lesson taught

- Give every step its own `variant`. Studio keeps the chosen preset when the learner moves between steps,
  so a step that leaves it unset can show the wrong picture under its narration.
- A try-it step whose answer is another preset needs `narrationByVariant` for that preset, or switching
  replays the wrong narration.
- Keep one picture in the words. If a step says a name is a label, not a box, no later line may say a name
  "holds" a value: say it "refers to" the value, or "reading nums gives …".
- Say the common term and show the symbol. The voice says "the closing tag", and `</h1>` lights up on that word. Never
  read symbols out ("with a slash"): point at them in the picture (the slash turns red). `html-layers/cues.mjs` does this.
- Narration is spoken by Kokoro: spell names so they are said right (`nums`, not `x`), and avoid
  sentences a listener can parse two ways ("through other changes").

## Giving a lesson its own look

Lessons drawn with Visualize's ready-made parts all look alike. `html-layers` shows how to avoid that:

- `scene.mjs` returns the same functions as the ready-made scenes (`update`, `setCamera`, `setTheme` and so on) and draws
  whatever it likes on the canvas it is given.
- Draw the idea itself. A first draft put code beside a page, and it looked like a lesson screen, not an explainer.
- Nothing may come from the network, fonts included: the concept frame blocks it.
- Tell a story about people who want something. The first lesson on HTML's history was a row of dates, and it was dull. `picture-tag` tells of one email and the argument it started.
- Say why each person thinks so, not only what they want, and check a quote against the whole email.
- When a piece is taken out, only what a browser would move may move. Read the result from a real page first.

## Filming a lesson as a video

A built lesson can also be recorded as a narrated MP4 for the blog or social posts:
- frames from Chrome's screencast;
- the time each voice clip starts, logged from the page;
- the two joined with ffmpeg.

Play stops at a try-it step, so the recorder presses Continue there. Press Play on the last step and the
lesson restarts. The recording scripts are not in this repo yet.
