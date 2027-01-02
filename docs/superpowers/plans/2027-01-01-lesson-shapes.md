# Lesson Shapes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Shorten the 29 HTML lessons and give each an order that follows from what it teaches, using only cards that already exist, with chapter 3 (lessons 14 to 21) as the trial the owner plays first.

**Architecture:** Two small code changes come first: the lesson-length limit, and a tool that reorders a lesson's cards together with both tutors' voice files and checks the result against `main`. Then each chapter is reshaped through the course pipeline's owner-edits process: choose cards with the lesson open, rewrite the tutor lines that no longer fit, show the owner the words and the cost, record, import, and stop for the owner.

**Tech Stack:** Python 3.13, Django 6.1 management commands, the course importer in `apps/blog/course_import/`, the recording scripts kept on `/Volumes/U34Bolt/learning_studio/keep/`.

**Spec:** `docs/superpowers/specs/2027-01-01-lesson-shapes-design.md` (approved by the owner on 2027-01-01). Read it with this plan.

**Not in this plan:** the audit's fixes (a reason after a wrong answer, the end-of-lesson screen, the stated course length and the rest). They have no approved design yet and get plans of their own.

## Global Constraints

- No card is reworded, no card is new, no lesson is added, merged or split. Cards are removed and moved.
- The first card of a lesson stays first and the last stays last (the recap film ends on the last card's question).
- A teaching lesson has at most two typed cards (`fill_blank_code`), never one straight after the other, none with more than three gaps. A gap is one key of the card's `solutions`: a gap shown twice in the code is typed once and counts once (my call).
- A fact comes before the card that uses it. On a lesson's new idea, a tap puzzle does not follow a typed one (LW-03).
- A teaching lesson ends with 6 to 8 graded cards; the check allows 5.
- A chapter quiz asks each skill once and the hardest skill twice. The typed-card limits do not apply to it (my call: it checks, it does not teach).
- No film is made or remade. A film that shows a removed card is listed for the owner.
- Nothing is recorded before the owner's yes to the new words and to their cost. ElevenLabs costs one credit a character.
- Recordings use each tutor's saved voice and kept scripts. Never plain text to speech through a connector. The kept scripts read the ElevenLabs key themselves; nobody opens, prints or copies `.env`.
- The agent never publishes, unpublishes or edits a Wagtail page. The owner unpublishes a chapter's lessons and sets the course private before an import, and publishes after.
- Chapter keys, skill slugs, `intro_video`, `recap_video` and `voice` keys do not change.
- Course files are not written on `main`. Every `manage.py` command is run with `DJANGO_SETTINGS_MODULE=learning_community.settings.development .venv/bin/python manage.py …`, and Docker must be running.
- Commit messages end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

Inputs the spec does not mention and that the tool will meet. Each has a test in Task 2.

1. A lesson with a voice file for one tutor only (lesson 23's first card has no Alto line; a future lesson may have no Joe file): the tool changes the files that exist and says which it skipped.
2. A keep list that is wrong: a number twice, a number past the last card, not starting with 1, not ending with the last card. Nothing is written and the message names the fault.
3. Two cards in one lesson that are exactly alike: the check matches each new card to a different old card.
4. A lesson that is not on the base branch (a chapter written later): the check says "new" and does not fail.
5. A rewritten line: the check does not fail on changed words, it lists them with their length, because that list is what the owner approves.

## File Structure

| File | Responsibility |
|---|---|
| `apps/blog/course_import/counts.py` | `MIN_CARDS` becomes 5 |
| `apps/blog/course_import/reshape.py` (new) | Pure functions: reorder cards, renumber voice lines, compare a lesson with its old version. No database, no git |
| `apps/blog/management/commands/reshape_lesson.py` (new) | Writes one lesson file and its voice files in a new order |
| `apps/blog/management/commands/check_reshape.py` (new) | Compares a course's lessons and voice files with a git ref; exits 1 on a broken rule |
| `apps/blog/course_import/tests/test_reshape.py` (new) | Tests for the three above |
| `docs/learning-research/curriculum.md`, `content/courses/README.md`, `.claude/agents/{lesson,question,scenario}-reviewer.md` | The words "8 to 15 cards" |
| `content/courses/html/…` | Lesson files, voice files, `work/` records, per chapter |

---

### Task 1: The lesson-length limit

Can start before PR #306 is merged.

**Files:**
- Modify: `apps/blog/course_import/counts.py:14`
- Modify: `apps/blog/course_import/tests/test_counts.py:66-78`
- Modify: `docs/learning-research/curriculum.md` (rule CU-08), `content/courses/README.md:61`, `.claude/agents/lesson-reviewer.md:41`, `.claude/agents/question-reviewer.md:43`, `.claude/agents/scenario-reviewer.md:37`

Leave `docs/learning-research/README.md:14` alone: its "8 to 15" counts rules in a sheet, not cards.

- [ ] **Step 1: Change the test first.** Rename it `test_four_and_sixteen_cards_fall_short_and_five_and_fifteen_do_not`, with sizes `((4, 4), (5, 5), (6, 15), (7, 16), (8, 1))` and these expected lines:

```python
[
    "lessons/04-lesson-4.json: 4 cards, wanted 5 to 15",
    "lessons/07-lesson-7.json: 16 cards, wanted 5 to 15",
    "lessons/08-lesson-8.json: 1 card, wanted 5 to 15",
]
```

- [ ] **Step 2: Run it and see it fail.** `manage.py test apps.blog.course_import.tests.test_counts` → one failure naming "wanted 8 to 15".
- [ ] **Step 3: Set `MIN_CARDS = 5`.** `MAX_CARDS` stays 15, so lessons not yet reshaped still pass.
- [ ] **Step 4: Run the module again.** All pass.
- [ ] **Step 5: Change the words.**
  - CU-08's title: "A lesson fits in about 3 to 6 minutes and about 5 to 10 cards". Its "Do": "about 4 minutes" becomes "about 3 minutes". Its "Fail it when": "clearly fewer than 5 or clearly more than 10 cards". Add to its "Why": "The owner lowered both numbers on 2027-01-01."
  - The README sentence and the three agent descriptions: "8 to 15 cards" becomes "5 to 15 cards", which is what the machine checks.
- [ ] **Step 6: Commit** as `feat: a lesson may have five cards`.

### Task 2: The reshape tool

Can start before PR #306 is merged. This is the test that the content tasks run against.

**Files:**
- Create: `apps/blog/course_import/reshape.py`, `apps/blog/management/commands/reshape_lesson.py`, `apps/blog/management/commands/check_reshape.py`
- Test: `apps/blog/course_import/tests/test_reshape.py`

**Interfaces (produced):**

```python
# apps/blog/course_import/reshape.py
Card = dict[str, Any]
Line = dict[str, Any]          # a voice file's line: {"card": int, "when": str, "say": str}

MAX_TYPED = 2
MAX_GAPS = 3
TYPED = "fill_blank_code"

def keep_problems(count: int, keep: list[int]) -> list[str]: ...
    # Faults in a keep list for a lesson of `count` cards: not 1-based numbers in range,
    # a number twice, first is not 1, last is not `count`.

def reorder(cards: list[Card], keep: list[int]) -> list[Card]: ...
    # The cards named by `keep` (old 1-based numbers), in that order. Raises ValueError
    # with keep_problems' messages joined when the list is at fault.

def renumber(lines: list[Line], keep: list[int]) -> tuple[list[Line], list[Line]]: ...
    # (kept, dropped). A kept line gets its card's new number; kept lines are sorted by
    # new card number and otherwise keep their order. A line with no "card" is kept as it is.

def order_of(old: list[Card], new: list[Card]) -> list[int] | None: ...
    # The old number of each new card, each old card used once; None when a new card
    # matches no unused old card (it was reworded or is new).

def shape_problems(old: list[Card], new: list[Card], *, is_chapter_quiz: bool) -> list[str]: ...
    # Broken rules, as sentences: a card that is not an old card; first or last card
    # changed; and for a teaching lesson more than MAX_TYPED typed cards, two typed cards
    # next to each other, a typed card with more than MAX_GAPS keys in `solutions`.

def changed_lines(old: list[Line], new: list[Line], keep: list[int]) -> tuple[list[tuple[Line, Line]], list[str]]: ...
    # (rewritten, problems). For each kept card, its old lines and new lines are paired by
    # "when". `rewritten` holds the pairs whose "say" differs. A problem is a kept card
    # that lost or gained a line, or a new line numbered for a card that is not there.
```

`reshape_lesson <lesson file> --keep 1,2,4,5,7,8,10,12 [--dry-run]`: finds the course folder two levels up, reorders the lesson's `cards`, and renumbers `voice/<file name>` and `voice/joe/<file name>` where they exist. Prints the old and new card count, each dropped line, and each voice file it did not find. Writes nothing when the keep list is at fault. Lesson files are written as `json.dumps(data, indent=2, ensure_ascii=True) + "\n"`; for a voice file, keep the `ensure_ascii` setting that reproduces the file as it was read.

`check_reshape <course_dir> [--chapter <key>] [--base origin/main]`: for each lesson file, reads the old version with `git show <base>:<path>` (and the two voice files the same way) and prints one block per changed lesson: `14: 11 → 7 cards, order 1, 2, 5, 4, …`, then `shape_problems`, then the problems and the rewritten lines from `changed_lines`, each as old words, new words and the new words' length without marks (`{gap|the gaps}` counts as `the gaps`). Ends with the total of rewritten lines and characters for each tutor. A lesson not on the base prints `new`; an unchanged one prints nothing. Exits 1 when any problem was printed. Rewritten lines are not problems.

- [ ] **Step 1: Write the failing tests** in `test_reshape.py`, as `SimpleTestCase` classes for the pure functions and a temporary-folder test for each command (the pattern of `test_counts.py`; for `check_reshape`, patch the one function that calls `git show`). Assertions to cover:

```python
# keep lists
keep_problems(4, [1, 2, 4]) == []
keep_problems(4, [2, 4])            # names the first card
keep_problems(4, [1, 2])            # names the last card
keep_problems(4, [1, 2, 2, 4])      # names the number given twice
keep_problems(4, [1, 5, 4])         # names the number out of range

# reorder and renumber: 5 cards, keep [1, 4, 2, 5]
reorder(cards, [1, 4, 2, 5]) == [cards[0], cards[3], cards[1], cards[4]]
kept, dropped = renumber(lines, [1, 4, 2, 5])
[(l["card"], l["say"]) for l in kept] == [(1, "one opens"), (1, "one right"), (2, "four opens"),
                                            (3, "two opens"), (4, "five opens")]
[l["say"] for l in dropped] == ["three opens", "three right"]
renumber([{"when": "opens", "say": "hello"}], [1, 2]) == ([{"when": "opens", "say": "hello"}], [])

# order_of
order_of(old, reorder(old, [1, 4, 2, 5])) == [1, 4, 2, 5]
order_of([a, a, b], [a, a, b]) == [1, 2, 3]          # twins each match a different old card
order_of(old, [*old[:1], reworded, old[-1]]) is None

# shape_problems (teaching lesson)
shape_problems(old, reorder(old, [1, 4, 2, 5]), is_chapter_quiz=False) == []
# one message each for: a reworded card, a changed first card, a changed last card,
# three typed cards, two typed cards side by side, a typed card with four keys in `solutions`
# a typed card whose template shows BLANK_1 twice and has one key counts as one gap
# the three typed-card rules give no message when is_chapter_quiz=True

# changed_lines
# same words after a move → ([], []); a changed "say" → one pair, no problem;
# a kept card whose "right" line is gone → a problem naming the card and "right"
```

  For the commands: `reshape_lesson` on a lesson with only an Alto voice file says that Joe's was not found and still writes; with a bad keep list it raises `CommandError` and leaves every file's bytes as they were; `--dry-run` writes nothing. `check_reshape` prints `new` for a lesson that `git show` cannot find and exits 0; exits 1 when a card was reworded; exits 0 and prints the pair when only a line's words changed.
  One more test reads every lesson and voice file under `content/courses/html/` and asserts that writing it back with the command's own writer gives the same bytes.

- [ ] **Step 2: Run them and see them fail.** `manage.py test apps.blog.course_import.tests.test_reshape` → import error for `reshape`.
- [ ] **Step 3: Write `reshape.py`**, then the two commands, with type annotations. The commands follow `course_counts.py` (a `Command` with `add_arguments` and `handle`, `CommandError` for refusals).
- [ ] **Step 4: Run the module.** All pass.
- [ ] **Step 5: Try it on the real course without keeping the result.** `manage.py reshape_lesson content/courses/html/lessons/16-next-door-on-the-same-site.json --keep 1,2,4,5,7,8,10,12 --dry-run` prints `12 → 8 cards` and eight dropped lines for Joe (two each for cards 3, 6, 9 and 11). `manage.py check_reshape content/courses/html` prints nothing and exits 0.
- [ ] **Step 6: Run the checks CI runs for this code:** `.venv/bin/mypy apps/ --config-file=mypy.ini`, `pre-commit run --all-files` twice, `manage.py test apps.blog`.
- [ ] **Step 7: One `/code-review` pass on the diff of Tasks 1 and 2.** Fix what is real and run the tests it touches again.
- [ ] **Step 8: Commit** as `feat: reorder a lesson's cards with its voice files`, push, and open a pull request for the design, this plan and Tasks 1 and 2. It changes no lesson.

### Task 3: Gate — PR #306

- [ ] **Step 1:** `gh pr view 306 --json state --jq .state` must print `MERGED`. If it does not, stop and tell the owner that the trial waits for it. Read the checks' results in a call of their own; `gh pr checks` hides a failure behind exit 0 here.
- [ ] **Step 2:** `git fetch origin`, then `git merge origin/main` into the working branch (outside the sandbox, as a single command; never a rebase).
- [ ] **Step 3:** `ls content/courses/html/voice/1[4-9]-*.json content/courses/html/voice/2*.json | wc -l` prints 16. `manage.py check_voices` prints "Every line matches its card."

### Task 4: Chapter 3 — choose the cards

Branch `content/html-shapes-chapter-3`, made from the branch of Task 2 after Task 3. Read first: `.claude/skills/build-course/shared.md`, `.claude/skills/build-course/owner-edits.md`, the "Reads" list and section 1 of `.claude/skills/lesson-writer/SKILL.md`, `docs/learning-research/lesson-writing.md`, `content/courses/html/work/story-bible.md`, `content/courses/html/work/chapters/links/plan.md`.

**Files:**
- Create: `content/courses/html/work/chapters/links/owner-notes.md`, `…/links/reviews/owner-1/changes.md`, `…/links/reshape.md`
- Modify: `content/courses/html/lessons/14-*.json` to `21-*.json`, `content/courses/html/voice/{14..21}-*.json`, `content/courses/html/voice/joe/{14..21}-*.json`, `…/links/plan.md`, `content/courses/html/work/status.md`, `content/courses/html/work/outline.md`, `content/courses/html/work/story-bible.md`

- [ ] **Step 1: Record the owner's notes before anything changes.** Three rows in `owner-notes.md` (`| # | Date | Note | What was done | Also changed |`), in the owner's words, dated 2027-01-01:
  1. "I also want smaller lessons, they are predictable in that they progress in exact same, rigid way. The final steps are the most painful." / "we don't have to consolidate lessons just remove some steps and shake things up a little. Either that or come up with a logical progression per app based on what is being taught." / chose "Shape by topic".
  2. What hurts: "The steps are repetitive and predictable", typed cards that grow, too many steps.
  3. Chose "Reorder and re-record".
  Set the links chapter's stage in `status.md` from `owner reviewed` back to `reviewed`.
- [ ] **Step 2: The outline sentence.** The owner approved the exact words with the design. In `outline.md`, "Each lesson teaches one idea and takes about 5 to 8 minutes." becomes "Each lesson teaches one idea and takes about 3 to 6 minutes." Record it in row 1. `course.json` has no matching field to change unless a search for "5 to 8" finds one. Give the changed outline a single look by `curriculum-reviewer`, saved in `reviews/owner-1/`.
- [ ] **Step 3: Rule 13 in the story bible**, under "Rules for every lesson": "13. A lesson's order follows from what it teaches (a new tag, a judgement, things used together, exact spelling): 6 to 8 graded cards, at most two typed cards, never one straight after the other, none with more than three gaps. Lessons next to each other do not unfold in the same order." This needs no yes (owner-edits, step 5).
- [ ] **Step 4: Write `reviews/owner-1/changes.md` before editing a lesson**, one row per lesson, filled in as each is chosen.
- [ ] **Step 5: Choose, one lesson at a time, 14 to 20.** For each:
  1. Print the lesson in full (`python3 /private/tmp/claude-501/s/159152791903/scratchpad/show.py <n>`, or read the file) with both tutors' lines beside each card.
  2. Name its shape from the spec's table and write down, for each card, the fact it states and the facts it needs. The chapter plan's notes such as "Put in words in card 4" are the source.
  3. Apply the spec's five keep rules, then its removal order, then the typed-card limits.
  4. Ask whether any kept card can move without breaking a fact-before-use pair or LW-03, and whether the move makes the lesson follow its shape's order. Move it if so. Lesson 16's order is settled: 1, 2, 4, 5, 7, 8, 10, 12, nothing moved.
  5. Run `reshape_lesson <file> --keep <list>`.
  6. Set `estimated_duration` to the new length, at about 40 seconds a graded card, rounded to a whole minute.
  7. Write the lesson's row in `reshape.md`: shape, old and new order, each removed card with the number of the rule that removed it, each moved card with why, and every tutor line that no longer fits (step 7).
- [ ] **Step 6: The chapter quiz, lesson 21.** One card for each of the chapter's skills, counting a skill brought back from an earlier chapter, the hardest skill twice, about ten cards, in an order that mixes choosing, building and typing. `course_counts` must still find every skill of the chapter in it.
- [ ] **Step 7: Read each lesson through in its new order with both tutors' lines.** A line no longer fits when it points back at a card that is no longer before it ("again", "this time", "like the last one"), counts ("a few times today", "the biggest one today"), or greets or says goodbye in the wrong place. List each in `reshape.md` with the card and the reason. Do not rewrite yet.
- [ ] **Step 8: Check across the chapter.** Story-bible rule 8 (each skill on at least two of the five pages, all four characters appear); each skill of an earlier chapter that a removed card practised returns within the next two lessons (keep rule 5); no two neighbouring lessons have the same sequence of card types.
- [ ] **Step 9: The films.** For lessons 14 to 21 read the transcript of the `LessonVideo` named by `intro_video` and by `recap_video` (in the local database) beside the new order. A film that shows or names a removed card goes in `reshape.md` under "Films for the owner". Nothing is remade.
- [ ] **Step 10: Update `plan.md`** for the chapter so that each lesson's card list is the new one.
- [ ] **Step 11: Machine checks.** `manage.py check_reshape content/courses/html --chapter links` exits 0; `manage.py import_course content/courses/html --dry-run` reports no problem but the live lessons it refuses; `manage.py course_counts content/courses/html --chapter links` passes.
- [ ] **Step 12: Commit** as `content: chapter 3's lessons reshaped by what each teaches`.

### Task 5: Chapter 3 — the new words

**Files:**
- Modify: the voice files of Task 4
- Create: `content/courses/html/work/chapters/links/rerecord.md`

- [ ] **Step 1: Write new words for each line listed in Task 4, step 7**, in that tutor's voice. Read the tutor's bio in the story bible and ten of his lines from neighbouring lessons first. Keep the marks (`{gap|…}`, `{page|…}`, `{answers|…}`) pointing at the same things, keep the line about as long as it was, and follow story-bible rules 4 and 5: Alto and Joe never give the answer before the learner has.
- [ ] **Step 2: `manage.py check_reshape content/courses/html --chapter links`** exits 0 and lists every rewritten line. Its list must equal the list in `reshape.md`; a line in one and not the other is a mistake in one of them.
- [ ] **Step 3: Write `rerecord.md`**: for each tutor a table of lesson, card, when, old words, new words and characters, then the totals and the credits (one a character, plus a tenth for takes that have to be done again).
- [ ] **Step 4: Commit** as `content: new words for the tutor lines that moved`.

### Task 6: Chapter 3 — the single look and the browser checks

- [ ] **Step 1: The look** (`shared.md`, "A single look"), saved in `reviews/owner-1/`: `lesson-reviewer` and `question-reviewer` on lessons 14 to 21, and a fresh `beginner-tester` on parts written by `beginner_view --out` for lessons 1 to 21 in order. Tell the two reviewers that cards were removed and moved but not reworded, and that their job is to find teaching that a remaining card rests on and that has gone. Mark the beginner's answers only after its report is saved.
- [ ] **Step 2: Answer every finding.** A finding can be fixed only by bringing a card back, moving one, or removing another: no rewording. Run Task 4's step 11 again after any change, and Task 5 if a line is affected. Park a finding that is refused, with the reason.
- [ ] **Step 3: The browser checks**, outside the sandbox, one at a time: `scripts/check-course.sh content/courses/html` and `scripts/check-course.sh --pool content/courses/html`. Both exit 0. Open every screenshot of lessons 14 to 21.
- [ ] **Step 4: Set the stage to `checked`, commit, push and open the chapter's pull request.** Its description says that nothing is recorded or imported yet.

### Task 7: Gate — the owner's yes to the words and the cost

- [ ] **Step 1:** Give the owner, in chat: each chapter 3 lesson's old and new order in one line; the lines to be recorded again, old words beside new, for both tutors; the characters and credits; the films listed in Task 4, step 9; and any parked finding. Say that recording runs the kept scripts, which read the ElevenLabs key from `.env` themselves.
- [ ] **Step 2:** Stop. Nothing is recorded until the owner says yes to the words and to the cost. Changed words from the owner are a note: record it in `owner-notes.md`, change the line, run Task 5's steps 2 and 3 again.

### Task 8: Chapter 3 — record and load

Only after Task 7's yes. Large files stay on `/Volumes/U34Bolt/learning_studio/`; check that it is mounted first.

- [ ] **Step 1: Find how Alto's lines for lessons 14 to 29 were recorded, before spending a credit.** Joe's way is kept: `keep/joe-voice/record_words.py <words file> <folder> <credit limit>`, `touch.sh` (the `-robot` file, not slowed), `prepare.py <lesson folder>`, and `keep/joe-voice/README.md`. Alto's folders `keep/alto-voice/lesson-<n>/` have the same layout (`rows.json`, `web/`, `ready/`) but his recorder for those lessons is not in `keep/alto-voice/`. Find it with `mcp__ccd_session_mgmt__search_session_transcripts` for `credits-lessons-14-29`, and read from it the model, the speed setting and whether `touch.sh` (which slows to 0.75) was then applied. Check the answer against a kept line: the file name of an existing Alto recording is `sha256(f"{voice_id}|eleven_v4|{text}")[:12]`, and running `touch.sh` and `prepare.py` on its raw file must reproduce the `duration` in its `ready/` `.json`. If that cannot be reproduced, stop and tell the owner; do not guess a setting.
- [ ] **Step 2: Record only the rewritten lines**, into each lesson's existing folder, with a credit limit equal to `rerecord.md`'s total for that tutor. The recorders skip a line that is already there, so the old recordings stay and are not paid for twice.
- [ ] **Step 3: Touch and prepare** each lesson folder as that tutor's kept scripts do.
- [ ] **Step 4: Check the recordings.** Transcribe the new files and compare them with the script (`keep/joe-voice/check_words.py` is the pattern); record again a line whose words differ. Listen for loudness and pace beside an old line of the same lesson: the check prints characters a second and LUFS for each, and a new line must sit inside the range of that lesson's old lines.
- [ ] **Step 5: `manage.py load_voice <voice file> <lesson folder>/ready --dry-run`** for each of the sixteen files. `load_voice` replaces all of a tutor's lines for the lesson and needs a recording for every line in the file, so the `ready/` folder must hold the old recordings and the new ones together. Lines of removed cards are simply no longer loaded.

### Task 9: Chapter 3 — import and the owner's verdict

- [ ] **Step 1: Ask the owner** to unpublish lessons 14 to 21 and set the course page's privacy to private (groups Editors and Moderators). Stop until they say it is done.
- [ ] **Step 2: Import**, as section 5 of `build-course` says: the dry run's `Database:` line says `learning_studio` and the host is local; then `manage.py import_course content/courses/html` and read every line.
- [ ] **Step 3: Load the sixteen voices** without `--dry-run`, then `manage.py check_voices` prints "Every line matches its card."
- [ ] **Step 4: Play it.** Ask the owner to publish the eight lessons and make the course public again; then play lessons 14, 16 and 21 to the end in the browser (entering by `/dashboard`), listening for a line that no longer fits and watching the recap film hand over to the last card.
- [ ] **Step 5: Report** in `work/chapters/links/report.md` under the headings of `build-course` section 5, set the stage to `imported`, close the three notes' rows, and give the owner the report.
- [ ] **Step 6: Stop for the owner's verdict on the trial.** A yes sets the stage to `owner reviewed` and opens Task 10. Anything else is a note, handled by owner-edits from its step 1. If the owner says the shapes are not enough, come back to the design before touching another chapter.

### Task 10: Chapters 1, 2 and 4

Only after Task 9's yes. One chapter at a time, each on its own branch and pull request, each repeating Tasks 4 to 9 with that chapter's key (`text-on-a-page` lessons 1 to 8, `lists` 9 to 13, `pictures` 22 to 29; read the keys from `course.json`). Differences to carry:

- **Lessons 2 to 13 have reading cards** (`heading`, `text`, `code_example`). They are cards to the tool and to `MAX_CARDS`, they are not graded, and they are not reworded. A reading card that states a fact a kept card needs stays ahead of that card; one whose only use was a removed card goes with it. The owner's exemption of these lessons from a rebuild still holds for everything but order and length.
- **Lesson 23 opens with a concept card.** It stays first, and Alto has no line on it.
- **Lessons 8 and 13 have a chapter end film and no recap.** Their last card still stays last.
- **Targets:** chapter 1 from 54 graded cards to about 44, chapter 2 from 33 to about 29, chapter 4 from 95 to about 58.
- After chapter 4: one fresh `beginner-tester` on all 29 lessons in order, saved in `content/courses/html/work/reviews/`, and its findings answered, before the last chapter's pull request is called ready.

### Task 11: Close

- [ ] Each pull request's description says what was run, what the owner still has to do (unpublish, publish, merge), and what was not checked.
- [ ] Update the memory file `course-system-roadmap.md` with the decision and where the work stands, and `html-course-audit.md` with which findings this work touched (finding 10 and part of 4).
- [ ] Tell the owner which of the audit's fixes are still open and ask which to design first.
