# Practice sessions: three quick jobs with the tutors

Status: approved by the owner, 2026-12-31. Replaces everything about films ("Watch and answer") in `2026-12-30-practice-any-time-design.md`. The rest of that design stands: quick puzzles, ten free rounds, sounds, Alto's own practice.

## Intent

The phone app's practice was going to show the course's recap films. The owner saw one on their iPhone and turned the idea down: "I don't like recycling videos like this. The videos I am looking for should be full screen on a mobile device and new content." Practice "is supposed to be coding practice and should be separate from the course material".

What they want instead: "Multi video, multi question flows", "not terribly cartoony but still in the same style [as the] previous videos but more focused", "videos that pause for a drag and drop answer" and "videos that show the output as the code changes with visual cues".

A **session** is that: about a minute and a half of full-screen, talking, moving practice. Code is on top and the page it makes is below. It stops three times for the learner, and what they do really changes the page.

## Decided by the owner

- "Code and its page" is the look, chosen from the ideas shown.
- A playable sample, Opening night at Moon Café. After the first version: "This is the right direction". After the second, with three characters talking: "Yes, write the design". The second is kept in `/Volumes/U34Bolt/learning_studio/keep/practice-sample-2/` and **is the model** for look, pace and tone.
- Shard joins: "She does not need to speak with a mouth. She can convey her thoughts wirelessly with a bit of robotic static."
- Voices: Orb is "Pip 3". Shard is "Selkie 1, Twin". Alto and Joe keep theirs.
- New content only, separate from the course.
- The first twelve sessions are HTML only. "CSS needs its own course", and the CSS sessions wait for it.
- From before, still true: ten free rounds then subscribe; Alto's own practice stays free; the "Little robot" sounds at the lower level; characters never stand frozen; the owner hears new voices and sees new sessions before learners do.

Everything marked *(my call)* was not discussed.

## Goals

1. A learner can start a session within two taps, and always has one to play.
2. Each question is answered by doing something to the code or the page, never by picking from a list of sentences.
3. A wrong answer shows what it would really do, and a character says so.
4. A new session, or a fix to one, reaches phones without a new version of the app.

## Non-goals

- Typing code. Buying in the app (its own project). Playing without a connection or an account.
- Sessions on the website. The page that plays them is on our site, but nothing there links to it.
- CSS sessions, until the CSS course exists. That course is a project of its own.
- Languages without a page to show, such as Python. They would need another kind of picture.
- The five social clips that part 4 of the old plan would have cut. They are dropped. *(my call: they are recycled too)*
- An editor for sessions in Wagtail.

## Anti-goals

- It must not feel like a lesson, or like a course video with buttons.
- No lives, countdowns or lost points. No buzzer. Nobody is told off.
- No voice over a still face.
- The page shown is never a drawing of what the code would do. It is what the code does.

## Approaches

1. **A web page inside the app (chosen, my call).** The app opens a full-screen page from our own site that plays the session. The characters are the website's own live 3D ones, a real browser draws the learner's page, and new sessions need no app update. It is how the approved sample is made. It costs one more package in the app, a few megabytes the first time a character is seen, and some care where the page and the app meet.
2. **Native Flutter screens.** The smoothest scrolling and touch, and no page to load. But the app has no 3D: every character's every gesture would be filmed, and mouths could not follow new lines. Showing HTML would need an imitation of a browser, which breaks the last anti-goal. New kinds of session would need an app update.
3. **Real video files with stops.** Closest to the word "video". But every wrong answer needs its own film, every change means filming again, and the files are large.

The older design said "native screens, not web pages inside it", for quick sounds and to reuse the puzzle widgets. That holds for puzzles, which stay native. Sessions reuse nothing native, and the sample's sounds answered at once.

## What people see

### The Practice tab

```
 Any time                     7 free rounds left
 ■■■□□□□□□□
 [ Three quick jobs   With the tutors. About 2 minutes. ]
 [ Quick puzzles      Five to tap. About 2 minutes.     ]
   (Mix) (Text) (Lists) (Links) (Pictures)
```

- "Three quick jobs" takes the place of "Watch and answer" and comes first. *(name and order: my call)*
- The subjects belong to the course, so they now sit with Quick puzzles only. Sessions are not sorted by subject: the learner gets the next one. *(my call)*
- If no session is in use, its card is left out.

### A session

1. **Cover.** Its title, one line, and Start. The tap on the card already counts as a tap, but Start stays: the page needs a moment to load, and sound should not surprise anyone.
2. **Three parts**, each with its own character and its own question. A bar at the top shows the place. Between parts the character on screen hands over by name.
3. **The end.** The last fix puts the page right, and a character says so. Then the app's own "round done" page comes, as after puzzles: "Two of three first time", rounds left, "Another round", "Quick puzzles", "Done".

On screen at all times: the code, the page it makes, one character with the words they are saying, pause, sound, and close. A tap on an empty spot skips to the next line. The words said and the words shown are always the same.

When code changes, the page changes with it, and a line of light runs from the piece of code to what it made.

### The four kinds of question

| Kind | What the learner does | Usually |
|---|---|---|
| **Put it in** | Drags a piece into the gap in the code, or taps it. Every piece really runs: the wrong one shows its own effect. | Alto |
| **Call it** | Sees new code that has not run yet, and picks which of three small pages it will make. Then it runs. After a wrong pick, the code that would have made that page runs too, and Orb says what it is. | Orb |
| **Find it** | Something is wrong on the page. Taps the exact tag that did it, not its line (the owner, 2026-12-31). A wrong tag lights up what it really makes, and Shard says what that tag does. | Shard |
| **Match it** | Two pages side by side: the one wanted, and theirs. Drags lines of code into order until they match. | Joe |

**A wrong answer is explained when it is picked, and only then** (the owner, 2026-12-31). Each one has words of its own; only the same tag used twice may share a reply. Someone who is right first time goes straight on.

The first three are in the sample. "Match it" is new *(my call)*: it gives Joe a part, and building something in order suits a gardener. A session has three parts of three different kinds. Characters keep their kind, so that a learner comes to know what is coming from who appears.

### The characters

- **Alto** hosts and gets things started. **Orb** is young and wonders: he asks, and is delighted to find out. **Shard** is light, calm and almost alien: few words, often a question. **Joe** is slow, gentle and plain.
- In practice they may talk about code. The course's rule that Orb and Shard don't know HTML is for the course.
- Alto and Joe have mouths that follow their words. Orb's face glows with his voice; he has no mouth in his model. Shard's rings spread while she thinks to you.
- One character is on screen at a time. When not talking they still breathe, blink and look about.

### The look, after the owner played it on their iPhone (2026-12-31)

- The page hangs as a **real sign**: a wooden frame with screws, on two chains. Another place may use another frame.
- The large thing in the sky or room looks **real**, not a flat shape: the café's moon has seas and craters. It may be a small picture.
- **Shard glows a little less** than in lessons, and her rings are fainter.
- The model is the third sample, in `keep/practice-sample-3` on U34Bolt.

### When things go wrong

- **The page can't load:** "This could not be opened", Try again and Close, as elsewhere in the app. No round is used up.
- **A recording can't load:** the words are shown for as long as they take to read, and the session goes on.
- **The phone can't draw 3D:** the character's portrait, with everything else as it is.
- **A call comes in, or the app goes to the back:** it pauses, and waits for a tap.
- **Closed halfway:** nothing is asked. The same session comes back next time, at its first unfinished part.

## Rules

### Rounds

A session is one round, with three steps where puzzles have five. The existing rules in `apps/api/services/play.py` apply unchanged: the server picks it and counts it, an unfinished one comes back, ten are free, and nothing is written to `PracticeAnswer`.

- `session` replaces `film` as the second activity. Its `subject` is always `mix`.
- The next session is the first one not yet played, in the order set by us. When all are played, the one played longest ago.
- A part is "first time" when its first answer was right.
- If a session is taken out of use while someone is halfway, a new round replaces it, as for films today.

### Where sessions live

- A session is **data, not code**: a folder in git, `content/practice/<name>/`, with its script (code, steps, words, answers and the reply to each wrong answer), its colours, its one large shape and any small pictures its page shows. Recordings are not in git.
- What moves is a **fixed set of effects** that every script can ask for, taken from the sample: typing, the line of light, a sway, the light dimming and coming back, a stroke being drawn, and the large shape moving on a step with each part. A session that needs a new effect needs a change to the player, but still no new app. *(my call)*
- A command checks a folder and loads it with its recordings into the site, as `load_voice` does for lessons. It refuses a script with a missing reply, a missing recording or a missing picture. That only the right answer gives the right page needs a real browser, so it is checked by a test that runs every script in git with each of its answers, before anything is merged. *(my call)*
- In Wagtail a session is a snippet that can be reordered and switched on or off, but not edited.
- Recordings are open to anyone who has the address, like the lesson voices. The scripts are only sent with a round. *(my call: a few loose voice lines give nothing away)*

### The page and the app

- The page is on our own site, at an address of its own, and works for nothing but this.
- The app asks the server for the round, as for puzzles, and hands the session to the page. **The sign-in never enters the page.** The page tells the app: ready, a part is done, finished, close. The app tells the server.
- The page can't open other pages, and the app lets it go nowhere else. It gets a strict security policy of its own and a review pass, like the preview frame.
- The learner types nothing, and the code run is ours. It is still shown the way the linked page puzzles do it (`frontend/src/components/puzzle/LinkedPage.tsx`): in a sandboxed frame that runs no script, cleaned by `cleanPage`. The usual cleaner would take out tags the sessions need, such as `<s>`, and could mend an unclosed tag that a question is about. The sample writes straight into its own page; that must not be copied.
- Old app, new session: the page is always the newest, so it only has to understand all sessions in use. The few messages between app and page carry a version number.

### Sound

- Voices and effects both play, also when the phone is on silent: a session was asked for, like a film. *(my call)*
- The sound button in a session silences both, and is remembered on that phone apart from the puzzle sounds.
- The effects are the "Little robot" ones, at the level of the sample.

### Recording

- **Never with plain text to speech for Orb and Shard:** it changed Orb's accent to British and lost Shard's Scottish one. They are read from their picked recordings (`from_pick.py`), the take that kept the accent is chosen (`drift.py`), then it is cut into lines (`cut.py`). These are in `/Volumes/U34Bolt/learning_studio/keep/shard-orb-voices/cafe/`. Alto and Joe are recorded as for lessons.
- A session costs about 900 ElevenLabs credits. The cost is said, and the owner agrees, before each batch.

### Accessibility

- Every drag can also be done by tapping. Targets are at least 44 points high; on the shortest phones the tags in "Find it" may be 35 *(my call: five lines must fit)*.
- VoiceOver and TalkBack read the code, the question and what changed. Nothing is told by sound or colour alone.
- With Reduce Motion a character's body holds still, but the mouth, the glow and the eyes go on: a voice never comes from a dead face. Today the 3D scene stops all of it together, so it needs a way to stop the body alone. Shard's rings glow without spreading. Changes appear at once.
- Large text: the words grow until they would cover the page, then stop.

## The first sessions

Each has its own small place and problem, stands alone, and explains the one thing it uses, so that no lesson is needed. Order is from easy to harder.

**Twelve to begin with** *(my call)*: all ten free rounds can be sessions without a repeat, and two are left to look forward to. Moon Café is the first. Proposed subjects:

| | Place | About |
|---|---|---|
| 1 | Moon Café, opening night | new lines, crossing out, a tag left open |
| 2 | A lost cat poster | headings and bold |
| 3 | A band's set list | numbered and dotted lists |
| 4 | A treasure map | links, and one that goes nowhere |
| 5 | A photo wall | pictures, and one that is missing |
| 6 | A train timetable | tables |
| 7 | A lab label | small raised and lowered figures |
| 8 | A recipe card | a list inside a list |
| 9 | A storybook page | paragraphs, a quotation, a dividing line |
| 10 | A scoreboard | table cells that span two columns |
| 11 | A riddle book | answers that fold away |
| 12 | A ticket booth | a form and its button |

The places and what each is about are proposals *(my call)*.

### How a CSS session will look, later *(my call)*

None is written now, but the player is laid out for them, so that they can be added without rebuilding it.

- The code panel shows the style rule being worked on, and under a thin line the piece of HTML it styles, in quieter colours. Together at most six lines, of which at most five can be tapped.
- The question is always about the rule. The line of light runs from the rule to everything it changes.
- The page may start with styling that is not shown, as the café's paper and letters do. Anything a question depends on is always shown.

### The places

They share one stage, as in the sample: the code panel, the page hanging under it, and a backdrop in deep colours. Each has its own colours and one large shape, as the café has its moon. The owner sees a still of each before it is built.

For each session the owner sees the words before they are recorded, then plays it before it is switched on.

## What happens to what exists

- **PR 346 (films in the app)** is closed without merging. Its lower sound level, and its way of being heard on silent if it still serves, move into the new work.
- **On the server**, films in practice are taken out: the `film` activity, `PracticeFilm` and `add_recap_films`. Film rounds are deleted. Nothing is live, so nobody loses anything.
- The recap films stay in the lessons.

## Left to the builder

The shape of the session script and of the messages; which web view package; where in `frontend/` the page lives and how it is built beside the main app; names and addresses; how portraits and models are kept on the phone; rate limits; how "Match it" fits a small screen.

## Building and checking

One pull request each, in this order:

1. **The player**, on the site, with Moon Café as its first script and all four kinds of question. "Match it" and a CSS part are tried in test scripts, on the shortest phone too, so that no later session needs a new layout.
2. **The server:** sessions as an activity, loading them, films out.
3. **The app:** the card, the full-screen page, the end page. Then the owner plays it on their iPhone. **Nothing more is recorded until they are happy with it there.**
4. **The other sessions**, in batches of three or four.

Checks:

- Player: a script for every kind, played right and wrong; the words shown are the words recorded; no overlap from 375 x 600 upwards; pause, sound, skip, resume at a part; a missing recording; no 3D.
- Every session script: each answer is run, and only the right one gives the right page.
- Server: the rules above, query counts, and Alto's next set unchanged.
- App: each message from the page, a page that never answers, and staying inside the page. An Android build.
- By the owner, on a real phone: sound, silent mode, how dragging feels, warmth of the phone. A simulator can't show these.

## Known limits

- The sample has been played through in Chrome on a Mac. Whether it also runs smoothly on the owner's iPhone, with sound, is asked before step 1 begins: the whole approach rests on it.
- Twelve sessions last a keen subscriber about half an hour. More are only scripts and recordings.
