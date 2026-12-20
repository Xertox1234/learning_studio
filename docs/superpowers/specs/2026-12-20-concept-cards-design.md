# Concept cards: Visualize lessons in the step player

Status: approved by the owner on 2026-12-20, with all three recommendations taken (see the end).

## What it is

A new card type in the step player. A concept card shows a short animated explainer, made with the
Visualize skill, between the reading cards and puzzles of a lesson. The learner can play it as a narrated
walk-through or step through it. Then they can change a preset or a slider and watch the picture follow,
with an optional try-it question.

The pilot is the "How Python names share lists" lesson already built and filmed
(`/Volumes/U34Bolt/learning_studio/tmp/visualize-video/python-names.html`, 1.4 MB with narration).

## Why a card and not only a video

- A video shows one path. The lesson file lets a learner switch "With copy()" to "No copy" and see `nums`
  change. That is the misconception, tried by hand.
- The same file can still be filmed as an MP4 for the blog, the landing page or social posts, with the
  method from the 2026-12-20 test.

## How it works (recommended: frame the built file)

1. **Authoring, outside the app.** Claude builds a lesson with the Visualize pipeline:
   - the model, its tests, the scene and the steps;
   - evidence pinned to primary sources, with source snapshots;
   - Kokoro narration;
   - the two independent reviews.

   The build runs in `sandbox-run` / `sandbox-net`, never on the laptop. The result is one HTML file with
   no network use. Checked: it makes no requests, uses no browser storage, and its fonts and audio are
   inline. A lesson takes about an hour of agent time. The reviews are a required gate: on the pilot they
   found three teaching bugs that every automated check passed.
2. **Storage.** The HTML is kept in the database, not under `MEDIA_ROOT`, because a file there would be
   served from the site's own origin with no sandbox. A Wagtail snippet `ConceptLesson` holds:
   - a title;
   - a slug;
   - the built HTML, as an uploaded file checked for size and type;
   - a plain-text transcript (the narration of each step);
   - the build date.

   Editors choose it from a new `concept_card` block in the lesson StreamField. The block has an optional
   card title and "intro" line.
3. **Serving.** A new view, `/concept-frame/<slug>/`, returns the stored HTML with its own policy, in the
   same spirit as `/preview-frame/`:
   `sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; media-src data: blob:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'`.
   - The document gets an opaque origin, so it cannot read the learner's session, cookies or the API.
   - `connect-src 'none'` keeps it offline even if a lesson file were tampered with.
   - The view is security code, so it gets the review pass.
4. **Player.** `lessonCards.ts` gains `{ kind: 'concept', block }`, and a `ConceptStep` component renders:
   - the card title;
   - an `<iframe sandbox="allow-scripts">` sized to the full-screen lesson area. The lesson already has
     phone layouts that its own check covers at 844×390 and 360×640;
   - a "Read the transcript" disclosure, for screen readers, for learners with no sound, and as the
     fallback when the frame fails to load.

   The app's light/dark theme is passed in the address as `#mode=studio&step=0&theme=dark`.
5. **Progress and the tutor.**
   - In v1 a concept card counts like a reading card: Next moves on, and no points are given.
   - The robot tutor gets the transcript as the card's context, so "I don't get this" works.
   - The scripted tutor hands out the transcript, one step per hint.

## Considered and not recommended

- **Port the lesson to React components.** This would give native styling and no iframe, but the engine
  (scene graph, camera, director, narration timing) is thousands of lines. We would own a fork of it.
- **Video only.** This is the cheapest option and needs no new security surface, but it loses the hands-on
  part.
- **The existing `embed` raw-HTML block.** It would put a third-party script into the app's own origin. No.

## Work, in order

1. Backend:
   - the `ConceptLesson` snippet and migration;
   - the `concept_card` block and its serializer entry;
   - the `/concept-frame/<slug>/` view with its policy and tests (policy string exact, opaque origin,
     404s, size limit).
2. Frontend:
   - the `concept` card kind;
   - `ConceptStep` with the iframe, the transcript disclosure and the theme hash;
   - Vitest for card splitting and rendering;
   - a browser check under Django.
3. Tutor: transcript as card context, and the scripted-tutor fallback line.
4. Pilot: upload `python-names` and place it in a Python course lesson on lists. Check it on desktop and
   phone in light and dark.
5. A short authoring guide in `docs/`: how to build, review, film and upload a lesson.

Steps 1 to 3 and the pilot's sources land in one PR, because none of them is usable alone. Uploading the pilot and placing it in a course is done by hand in Wagtail.

## Decisions (owner, 2026-12-20)

1. **Approach:** frame the built file. Chosen.
2. **Where lesson sources live:** the lesson sources (model, scene, steps, evidence, snapshots, about
   20 KB each) could go in this repo under `content/concepts/<slug>/` so they survive and can be
   rebuilt. Otherwise they stay on U34Bolt with only the built file uploaded. Chosen: in the repo.
3. **Points:** whether the try-it question on a concept card should ever give points. The frame is
   untrusted, so any "passed" message from it can be faked. Chosen: no points, as a self-check only.
