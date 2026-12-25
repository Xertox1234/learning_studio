# Alto teaches the lessons: plan (APPROVED by the owner 2026-12-25, with all four picks)

Written 2026-12-25. The picture (`shots/`), lesson 1's lines and their recordings (`keep/alto-voice/lesson-1/`) are approved. Nothing is built in the app.

**Goal.** Alto stands big beside the lesson, talks the learner through it in his own voice, and looks at what he is talking about. First in lesson 1 of the HTML course, then in the other lessons once you have watched lesson 1 and like it.

## You decide

| # | Question | My pick | Why |
|---|---|---|---|
| 1 | Does Alto know HTML? The story notes say none of the four characters does. In the trial he teaches it. | **Yes, Alto knows it. Orb, Shard and Joe still don't.** | One friendly teacher is your original idea. The learner still makes every fix. The approved videos and the printed cards stay as they are; only the story notes change. Where a card says "Alto's notices", he says "my notices". |
| 2 | Does he read the card word for word, or say his own lines? | **His own short lines, written for him** | Cards contain code such as `<p>`, which sounds bad read aloud. Own lines let him say "my page" and light up the part he means. |
| 3 | What if a learner picks another tutor? | **The others stay as they are today: small, in the bottom bar, silent** | Only Alto has a mouth and a voice. Alto is already the tutor everyone starts with. |
| 4 | Does he talk by himself on each card? | **Yes, with a sound button that is remembered** | That is how the trial works. One press turns the sound off for good. |

## What learners see

Wide screen (phones: a short strip with Alto's head and his words, which stays under the header while the card scrolls):

    +----------------------------------------------------+
    |  x   Lesson name               o o o o o    3 / 11 |
    +-----------------+----------------------------------+
    |  what he says   |                                  |
    |                 |     the same lesson card         |
    |                 |     as today                     |
    |      ALTO       |                                  |
    |   (big, alive)  |                                  |
    | sound again still|                                  |
    +-----------------+----------------------------------+
    |                          [Hint] [Check / Continue] |
    +----------------------------------------------------+

The cards, exercises, points and buttons stay as they are. The code-beside-page screen from the trial is **not** part of this plan.

| Moment | What Alto does |
|---|---|
| Opening card and intro film | Nothing. The film keeps its own narrator, and he starts on the first card after it. |
| A new card | Says one or two short lines and looks at the part he means, which lights up: a gap, a line or piece of code, the page result, or the answer buttons as a group |
| Learner starts to answer | Stops talking at once |
| Right answer | Is pleased, and says in one line why it is right |
| Wrong answer | One of a few kind lines, such as "Not quite. Look at the marked part." |
| Hint | Points at the gap with a general line. The hint itself is shown as text, because the app makes it up on the spot. |
| Questions | None in lesson 1: this course is free, so its tutor gives hints only. The ready-made questions from the trial are left out. In a paid course, AI answers stay text only for now, because a live voice would cost money for every answer. |

He never says or lights up the answer before the learner has given it.

## Rules it must keep

- **Sound:** browsers block sound until the learner presses something. If a lesson is reopened partway, he waits with a play button.
- **No recording, or it won't load:** the browser's own voice says the line, as you decided. With sound off, the words still appear.
- **Everything he says is also shown as text**, for people who can't hear it.
- **Movement:** accessibility rules allow at most five seconds of movement that starts by itself, unless there is a way to stop it. Today he freezes after five seconds, which would bring the dead stare back. So he gets a "hold still" button. People whose device asks for less motion get a still picture of him, with his voice.
- **Changed lesson text:** each recording remembers the card text it was made for. If that text changes, he stays quiet on that card, and a check command lists what needs recording again.
- **Slow phones:** if the 3D figure can't run, his picture is shown, as today. We measure this on a phone-sized screen before calling it done.

## Recording: cost and size

Measured on the trial: 27 lines, 1,779 letters, just under 3 minutes, 2 MB. The account shows 988 credits for 29 recordings, those 27 and two tests, so **at most about 0.55 credits per letter**.

| | Letters | Credits | Speech | Files |
|---|---|---|---|---|
| Lesson 1 | about 1,900 | about 1,100 | about 3 min | about 2 MB |
| All 13 lessons | about 33,000 | about 18,000 | about 53 min | about 38 MB |

These estimates use the text on today's cards. His own lines should be shorter. Allow half as much again for retakes. The account has about 129,000 credits left this month.

Every batch is recorded only after you have read the words and said yes to the price.

## Steps

1. **A picture of the screen**, wide and phone, in the app's real look. No code, no recording. *You approve it.*
2. **Alto's lines for lesson 1**, as text to read. *You approve the words and the price.* Then I record them.
3. **App change 1: his mouth and round eyes** move from the trial into the real tutor code. This changes Alto **everywhere he appears**: every lesson, exercise pages and the course welcome page. His still picture is redrawn to match. The other four tutors must look exactly as before.
4. **App change 2: storing the voice.** Recordings, timings and mouth movements for each lesson, plus the check command.
5. **App change 3: the lesson screen.** The big Alto column, speaking, looking, lighting up, and the sound and hold-still buttons.
6. **Lesson 1 on your Mac.** *You watch it.* Only then do we talk about lessons 2 to 13.

The app changes are written properly with tests and a review, not copied from the trial. Merging stays with you, and so does publishing.

## Not in this plan

A live voice for AI answers. Voices for Orb, Shard and Joe. New lessons or exercises. The recap videos. The coding exercise pages.

## Notes for the builder

- Screen: `StepPlayer`, `StepTutor` and the existing `.sp-chat-open` column (360 px, from 1024 px wide). Alto's column is a second state of that layout; narrower screens need their own rule. The avatar node already survives from card to card.
- Speech hooks: card shown (`index`), verdict (`StepTutorSlot` status), hint (`syncPuzzle`). Lines are written per card; hint and wrong-answer lines are a small shared set. `ai_hints` are joined into the explanation shown after a right answer (`parse.ts`, `joinNotes`), not used as hints.
- Voice data: a snippet beside `LessonVideo`, named from the lesson file as `intro_video` is. One manifest per lesson (card, moment, hash of the card's printed text, words, highlight marks, letter timings, mouth track) plus the MP3s, fetched with the lesson and never bundled. Files sit under `MEDIA_ROOT`, open to anyone with the address: fine for this free course, not for a paid one.
- Highlight targets: gaps (`store.setHinted` marks one today, but it means "hint used", so voice needs its own mark), whole lines (line decorations as in `wrongLines.ts`), `ResultPreview`, quiz options. Pieces of fixed code need a small new CodeMirror mark extension; placeholders are replaced widgets, so ranges count from the template.
- The linked code-and-page view of HTML puzzle cards is being built in its own session (asked for 2026-12-25). Alto's highlight and that view's selection must share one look; build step 5 on top of it.
- Phone strip: hide it while the on-screen keyboard is open; say it again and hold still sit behind its "more" button.
- Before a card is answered, highlights may only target parts that do not reveal the answer. The importer checks this.
- Model: `robot-mouth.glb` replaces `robot.glb` and must pass `characters.test.ts` (no meshopt, textures beside the file). New `robot-portrait.webp`, also used by `WelcomeScreen` and the picker. Eyes: `aliveFace.ts`, Alto only, keeping the visor limits. The jaw follows the audio clock.
- `MOVE_SECONDS` (WCAG 2.2.2) stays for the footer tutors. The column replaces it with the hold-still control. Audio over 3 s needs the stop control (WCAG 1.4.2).
- Screen readers: his words must not be announced over his own voice. Decide with the accessibility audit in step 5.
- Production CSP: `default-src 'self'` covers same-site audio; the manifest is same-site too. Test Safari and a real phone, neither of which the trial covered.
- `todos/P3-2026-12-12-tutor-lip-sync-headaudio.md`: Alto does not need HeadAudio, because the recordings carry timings. It could still serve a live voice, so the todo stays as it is until the owner decides.
- The pictures, lines and scripts named here are on the owner's external drive, under `learning_studio/alto-in-lessons/` and `learning_studio/keep/alto-voice/`.
