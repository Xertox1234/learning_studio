---
name: lesson-video
description: Use when making, changing or planning a video for a course lesson or chapter - an intro, a chapter film, or a recap that stops at the lesson's last question - or when a new video has to match the look and energy of the approved ones. Also use when a lesson's words changed after its video was made. Not for concept explainers (content/concepts), for Alto's spoken lines in a lesson, or for AI-generated video.
argument-hint: "<course folder> <chapter key or lesson number> [intro | chapter | recap]"
---

# Make a lesson video

The videos are films written in code: a web page draws every frame, a free voice on this Mac narrates, and music and effects are written in code. Nothing here costs credits. The approved films are the standard, so start each new one from an approved one and compare it with one before the owner sees it.

Read these first, whole:

- `style.md` beside this file: the look, the energy and the voice, and what the owner turned down.
- `kinds.md`, the part on the kind you are making.
- The lesson file, every card of it. For a chapter film, every lesson of the chapter.

## Before you start

| Check | If not |
|---|---|
| The owner asked for this video, or the chapter's plan lists it and they said to start | Ask |
| The owner has said yes to the lesson (`owner reviewed` in `work/status.md`, or in chat) | Wait: a changed lesson can mean a new film |
| U34Bolt is mounted and Docker is running | Say so and stop |
| No other session is making a voice or rendering | Wait. Two voice boxes at once froze this Mac |

Make one film at a time, and show it before you start the next.

## Where things are

`$L` is `/Volumes/U34Bolt/learning_studio`.

| What | Where |
|---|---|
| Approved films, read only | `$L/keep/lesson-intros/*.mp4`, `$L/keep/lesson-recaps/*.mp4` |
| Their source | `source/` in each of those folders |
| Where you work on intros and chapter films | `$L/tmp/lesson-intro/<name>`: `l14` for lesson 14, `c3` for chapter 3 |
| Where you work on recaps | `$L/tmp/lesson-recap/<name>`: `recap14` |
| Shared tools | `kit/` in each work folder |

If a work folder is gone, copy its `source/` back. In `keep/`, only ever add: never change or delete a file there. A course other than HTML puts its own name in front of the work folder's name and the slug.

## Steps

Run the commands from the work folder. Chrome, the voice box and Docker need the sandbox off.

1. **Pick the model.** From the table in `style.md`, choose the approved film whose idea is closest. Look at its frames, and read its `lines.json`, `beats.json`, `cues.mjs` and film source.
2. **Find the one picture.** The idea itself has to be seen happening, as something physical. Write it in a sentence: "a missing slash lets the heading's light flood the page, until the slash shuts it off". If the sentence only describes code appearing, find another. Never use the picture of an earlier film again.
3. **Write the words** in `lines.json`, by the shape in `kinds.md`. Then hold them against the lesson: no question's answer is given away, every fact is true, and names, pages and problems are the lesson's own.
4. **Record the narrator:** `bash kit/voice.sh <name>`. It prints when each word is said. Listen for trouble in that list: a word it heard wrong is probably said wrong.
5. **Set the beats.** Decide when each clip starts, and put every moment of the picture on the word it belongs to, in `beats.json`. `E` is when the ending starts.
6. **Draw it,** starting from a copy of the model's source. The newest intros are written by a `make.py`: change that, not the `film.html` it writes.
7. **Look before rendering:** `node kit/render.mjs <name> look <seconds...>`, with a moment for every beat. Open every picture. Fix words that overlap, leave the frame or run behind the code window, and any code the browser would not accept.
8. **Sound and render:** `node kit/score.mjs <name> <E>`, `node kit/render.mjs <name> all <length>`, then the mix command in `kinds.md`.
9. **Check it,** as below.
10. **Show the owner** the film. A file over 30 MB does not reach their phone: send a copy made with `-crf 22`. Say what the picture is, and what you could not judge. Then stop and wait.
11. **After a yes:** copy the film to `keep/` and make it read only, copy its source to `keep/.../source/`, run `compare_film.py --learn`, set its row in the chapter plan to `approved`, and add anything new you learned to `style.md`. Then "Into the app".

A "yes, but" is a change: make it, check it again, show it again.

## Check it

`S` is this skill's `scripts/` folder, and `PY` is the project's `.venv/bin/python`.

```bash
$PY $S/compare_film.py "<film>" --like "<approved film>" --kind intro   # the numbers, and sheet.jpg
$PY $S/compare_film.py "<film>" --strip 14.2                            # one movement, frame by frame
$PY $L/keep/lesson-intros/web-tools/flash.py "<film>"                   # flashing: PASS, or LOOK
```

1. **The numbers.** Each is shown beside the range of the approved films. `LOOK` is not a failure: say why the film differs, or fix it.
2. **`sheet.jpg`.** The new film is above the white line and the approved one below. Would somebody who saw both say they are one series? Compare the size of the words, how full the frame is, the colours, how often the picture changes, and how much of the screen moves.
3. **A strip** of each big moment, and of each place where a character's face appears.
4. **Sound against picture:** in `beats.json` and `cues.mjs`, every big movement has a sound on it, and the word is said as it lands.
5. **Flashing** can harm somebody with epilepsy. `LOOK` names a second and whether it is light or red: make a strip there. If an area really goes bright and dark, or red and not red, more than three times in a second, make it fewer or smaller and check again. If it is only letters or shapes moving past, it is not a flash: say so when you show the film. Two approved films say `LOOK` for that reason, chapter 1 at 95 s (sliding words) and lesson 2 at 7 s (two lines changing places).
6. **The answers.** Read the lesson's questions again beside the film's words and code window.

You cannot watch or hear a film as a person does. You see frames and read numbers. Say that when you show it, and never tell the owner that it feels right.

## Into the app

Only when the owner says so. The files go to Wagtail, never into git.

```bash
$PY $S/web_copy.py <work folder> "<film>" html-lesson-14-intro <poster second> $L/keep/lesson-intros/web <start ms of each clip...> --ending <E in ms>
```

A chapter film has no `--ending`. Choose a poster that shows the problem as a picture, usually about ten to twenty seconds in: no face, no title card, and no finished code that a card asks for. The play button covers its middle. Read the captions once against the film's words, join one that shows for less than a second to its neighbour, then upload and connect the film as "Lesson videos" in `content/courses/README.md` says. The lesson file names it in `intro_video`, and `course.json` names a chapter's in `end_video`. The importer leaves a live lesson alone, so that one takes two steps:

1. Look at the lesson's page in Wagtail first. If it has edits that are not published, stop and ask: publishing the film would publish them too.
2. Choose the film there and publish. Name it in the lesson file as well, or an import into another site gives the lesson no film.

Then play it in the lesson itself, with captions. The film comes after the opening card's Start. In a chapter's first lesson the chapter's own page comes before that card.

**To replace a film that is already there,** save the new one in `keep/` under a new name that ends like the old one (`HTML lesson 1 new intro.mp4`), and give its web copy a new name too. Then change the files and the transcript in the film's own entry in Wagtail and keep its slug: every lesson that names it plays the new one, and no page has to be published.

**A recap** takes the place of the lesson's last card, starts by itself and asks that card's question. Make its web copy with `--stop` in place of `--ending`, and a poster from before the stop:

```bash
$PY $S/web_copy.py <work folder> "<film>" html-lesson-14-recap <poster second> $L/keep/lesson-recaps/web <start ms of each clip...> --stop <stop in s>
```

It also writes `html-lesson-14-recap-ending.txt`, what is said after the stop. Beside it, write `html-lesson-14-recap.json` by hand, like the ones already there: `title`, `stop_at`, `asks` (the question and answers, word for word from the lesson's last card) and `wrong_hint` (what to look at again; it must not give the answer away). Those are the recap fields in Wagtail. Then connect it as above, in "Recap video" on the lesson's page and as `recap_video` in the lesson file.

Play it to the end in the lesson, wide and at phone width: the film, the stop, a wrong answer, the right one, the ending. If the lesson shows a plain question and no film, the question no longer matches its last card, or the server still runs the code from before a pull: one started with `--noreload` needs a restart.

## When a lesson changed after its film

Compare the lesson with the film's transcript in `keep/lesson-intros/web/`. Tell the owner each line or picture that no longer fits, and let them decide. Usually one clip and its frames can be made again: `render.mjs` takes a first and last frame.
