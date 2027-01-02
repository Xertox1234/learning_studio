# Course files

One folder per course. `manage.py import_course` turns it into a Wagtail course page and lesson
drafts. Design: `docs/superpowers/specs/2026-12-20-course-importer-design.md`.

```
content/courses/<course>/
  course.json
  lessons/01-<name>.json
  lessons/02-<name>.json
  voice/01-<name>.json
  voice/joe/01-<name>.json
  pool/<chapter-key>.json
  work/
```

The number at the start of a lesson's file name is its lesson number. No two files may share one.

`sample-html/` is a small example that uses the common card types. It is the importer's test
fixture. Its concept card names a stub lesson (`check-fixtures/concepts.json`) that your database
does not have, so importing it there reports a problem.

`html-picture-trial/` holds one lesson, a trial of "watch, then do": the explainer in
`content/concepts/picture-tag/` first, then short tasks. It is meant as lesson 23 of the HTML course
and is kept apart until the chapters before it are written. Its dry run reports a problem until the
explainer is uploaded in Wagtail.

## From files to learners

1. **Check it.** `scripts/check-course.sh content/courses/<course>` imports the course into a
   throwaway database and plays it in a browser. Run one check at a time: every run uses the
   same database, so a second run started meanwhile drops the first one's database.
   `scripts/check-course.sh --pool content/courses/<course>` plays the question pool instead, with
   one lesson for each pool file.
   The check is a new learner who opens lesson 1. It expects the welcome exactly when `course.json`
   has one and walks every screen; meets a card at the start of each chapter; is shown each pop-up
   of the lesson tour once and never again; answers every quiz and puzzle; and finds every lesson
   done on the Dashboard. Then, as an editor, it saves every page. `report.md` names what failed,
   beside a screenshot of each screen.
2. **Look first, then import** into the development database:

   ```bash
   DJANGO_SETTINGS_MODULE=learning_community.settings.development \
     .venv/bin/python manage.py import_course content/courses/<course> --dry-run
   ```

   Then run it again without `--dry-run`.
3. **Review** the drafts in Wagtail.
4. **Publish.** Publish the lessons, then remove the course page's privacy restriction. Until then
   only editors can see the course. Lessons can go live one at a time, before their chapter or the
   course is finished: learners see the published ones, and "Course Complete!" waits until every
   chapter has a published quiz.

A finished course also has counts that the importer does not check:

```bash
DJANGO_SETTINGS_MODULE=learning_community.settings.development \
  .venv/bin/python manage.py course_counts content/courses/<course>
```

In each chapter every lesson has 8 to 15 cards, the chapter quiz asks every skill of the chapter,
and the chapter's own pool file has at least three items for each of them; items in another
chapter's file do not count. It lists what falls short and exits with status 1. `--chapter <key>`
counts one chapter. It refuses files it cannot read, but does not repeat the dry run's other
checks, so get the dry run clean first. The database is not used. A shortfall does not stop an
import. `sample-html` falls short, as expected: it is only an importer example.

`manage.py beginner_view <lesson or pool file> --out <new folder>` writes the file in parts, as a
beginner meets it. With `--mark <answers.json>` instead, it marks answers keyed by card position.

## What the importer does and does not do

- It prints the database it is using first. If any file or page has a problem, it lists them all,
  writes nothing and exits with status 1. `--dry-run` checks and reports, and writes nothing.
- It **never deletes** a page, a chapter or a skill. A chapter or skill no longer in the files is
  listed as kept. A lesson whose file is gone is listed as orphaned. Delete in Wagtail if wanted.
- It **never overwrites your work**. A lesson that is live, was edited in Wagtail since the last
  import, or was not made by the importer is listed as refused and left alone. So is a course page
  that is public, was edited, or was not made by the importer. A refusal is not an error.
- A lesson whose file has not changed is left unchanged. A changed one gets a new draft revision.
  The course page, when `course.json` changes, is updated and published, and stays private.
- A lesson is matched to its page by file name, then by `slug`. Change both at once and you get a
  second page. A chapter `key` and a skill `slug` should never change once imported.
- It needs exactly one learning index page. To create a course it also needs the Editors and
  Moderators groups.
- Fields of the course page that the files do not name (instructor, price, image, tags and so on)
  are left as they are.

## `course.json`

| Key | Required | Notes |
|---|---|---|
| `slug` | yes | Letters, numbers, `-`, `_`. Matches the course on re-import |
| `course_code` | yes | At most 20 characters, used by no other course |
| `title` | yes | At most 255 characters |
| `short_description` | yes | Plain text, at most 300 characters |
| `detailed_description` | yes | Rich text |
| `difficulty_level` | yes | `beginner`, `intermediate` or `advanced` |
| `estimated_duration` | no | At most 50 characters |
| `is_free` | no | `true` or `false` (default `false`) |
| `chapters` | yes | A list, in course order |
| `welcome` | no | A list of welcome screens, in order, at most 8 (see below) |

A chapter is `{"key", "title", "description", "end_video", "skills"}`. `key` (required, at most 60 characters)
is the chapter's permanent id and `title` (required, at most 120) may change. `description`,
`end_video` and `skills` are optional; a chapter without `skills` has none. `end_video` is the slug
of the film offered after the chapter's quiz (see Lesson videos). A skill is
`{"slug", "name", "description"}`: `slug` (required, at most 60) is used once in the whole course,
`name` is required (at most 80) and `description` is optional (at most 200).

### Welcome screens

`welcome` holds the screens that introduce the course before lesson 1. Each screen is an object:

| Key | Required | Notes |
|---|---|---|
| `title` | yes | Plain text, at most 80 characters |
| `text` | no | A list of plain paragraphs above the extra |
| one of `pictures`, `example`, `chapters`, `points`, `people` | no | The extra; two in one screen is a problem |
| `more_text` | no | A list of plain paragraphs below the extra |

Every screen needs `text`, `more_text` or an extra. A paragraph is at most 400 characters.

| Extra | Value |
|---|---|
| `pictures` | 1 to 6 character ids |
| `example` | `{"before": "...", "after": "...", "label": "..."}`: plain text, the same as rich text, and words saying what the picture shows. All three are required |
| `chapters` | `true`: the course's own chapters are listed |
| `points` | 1 to 4 of `{"title": "...", "text": "..."}` |
| `people` | 1 to 6 of `{"name": "...", "picture": "...", "line": "..."}`, where `picture` is a character id |

The character ids are the values of `UserProfile.TUTOR_CHOICES` in `apps/users/models.py`; the dry run
lists them when one is wrong. Apart from `example.after`, every value is plain text.

## Lesson files

| Key | Required | Notes |
|---|---|---|
| `slug` | yes | Unique in the course; letters, numbers, `-`, `_`; at most 255 characters |
| `title` | yes | At most 255 characters |
| `intro` | yes | Rich text |
| `intro_video` | no | The slug of a lesson video, played before the first card (see Lesson videos) |
| `recap_video` | no | The slug of a recap, which stops to ask the lesson's last question (see Lesson videos) |
| `voice` | no | The slug of a lesson voice, what the talking tutor says (see Lesson voices) |
| `chapter` | yes | A chapter `key` from `course.json` |
| `is_chapter_quiz` | no | `true` for the chapter's quiz lesson |
| `estimated_duration` | no | At most 50 characters |
| `cards` | yes | A list, in the order the learner sees them |

Any other key is a problem, here and in `course.json`.

The rules the editor enforces on a published lesson apply to drafts here too:

- A lesson ends with a `quiz` card, and `correct_answer` is the position of one of its `options`,
  counting from 0.
- Every `quiz`, `fill_blank_code`, `multiple_choice_code` and `tap_build_code` card has a `skill`
  from its lesson's chapter or an earlier one.
- A chapter's lessons are numbered one after another, chapters follow course order, and a chapter
  quiz is the last lesson of its chapter.

## Cards

Write a card's fields beside its `type`:

```json
{"type": "quiz", "question": "...", "options": ["a", "b"], "correct_answer": 0, "skill": "s"}
```

The fields may also go under `value`. A callout **must** use this form, because one of its own
fields is called `type`:

```json
{"type": "callout", "value": {"type": "tip", "title": "...", "text": "<p>...</p>"}}
```

`text` and `heading` are a single value: `{"type": "heading", "value": "Links"}`.

| Card | Required fields | Optional fields |
|---|---|---|
| `text` | `value` (rich text) | |
| `heading` | `value` | |
| `code_example` | `language`, `code` | `title`, `explanation` (rich text) |
| `callout` | `type` (`info`, `warning`, `tip`, `danger`), `text` (rich text) | `title` |
| `quiz` | `question`, `options`, `correct_answer`, `skill` | `explanation` (rich text) |
| `fill_blank_code` | `language`, `template`, `solutions`, `skill` | `title`, `alternative_solutions`, `ai_hints`, `expected_output` |
| `multiple_choice_code` | `language`, `template`, `choices`, `solutions`, `skill` | `title`, `ai_explanations`, `expected_output` |
| `tap_build_code` | `language`, `template`, `solutions`, `skill` | `title`, `distractors`, `explanation`, `expected_output` |
| `concept_card` | `lesson` (a concept lesson's slug) | `title`, `intro` |
| `runnable_code_example` | `language`, `code` | `title`, `mock_output`, `ai_explanation` |
| `interactive_exercise` | `title`, `instructions` (rich text) | `starter_code`, `solution`, `hints` |
| `video` | `video_url` | `title`, `description` (rich text) |

`language` is `python`, `javascript`, `html`, `css`, `sql` or `bash` for `code_example`, and
`python`, `javascript`, `html`, `css`, `java` or `cpp` for the other cards that have one.

A concept lesson is not imported. Upload it in Wagtail first (`content/concepts/README.md`).

### Lesson videos

The `lesson-video` skill makes one that matches the approved films.

A video is not imported either. Upload it in Wagtail first, under Snippets, Lesson videos: an MP4
made for the web (H.264 and AAC, 1280x720, "fast start"), a poster picture, English captions
(`.vtt`) and the transcript. Its slug is what `intro_video`, `recap_video` and `end_video` name; one that is not
there is a problem. The files are the last word: a lesson or chapter whose file names no video has
none after the import. Check a new film for flashing (more than three flashes in a second) before
uploading it. The web copies of the HTML course's twenty-nine films, with their posters, captions and
transcripts, are in `/Volumes/U34Bolt/learning_studio/keep/lesson-intros/web/`. Each is named after its slug,
except lesson 1's: its film was made again, so upload `html-lesson-1-new-intro.*` with the slug
`html-lesson-1-intro`. Lessons 3 to 7 and 9 to 12 and chapter 2's film have a newer poster,
`<slug>-new-still.jpg`: upload that one.

A recap also fills in the last group of fields: the second it stops at, the question it asks (the
question, then one answer a line with `* ` before the right one), what is said after the stop and a
hint after a wrong answer. It takes the place of the lesson's last card, so that card must be a quiz
with the same words. The import refuses any other. If the card is changed later, the lesson shows it
without the film. The web copies of the recaps are in
`/Volumes/U34Bolt/learning_studio/keep/lesson-recaps/web/`, each with a `.json` of those fields.

### Lesson voices

The words the talking tutor says in `lessons/01-<name>.json` are in `voice/01-<name>.json`:

```json
{
  "slug": "html-lesson-1-voice",
  "title": "HTML lesson 1: Alto",
  "lines": [
    {"card": 2, "when": "opens", "say": "Now make a whole paragraph in {gap|this gap}."},
    {"card": 2, "when": "right", "say": "There it is!"}
  ]
}
```

`when` is `opens` or `right`. `{gap|this gap}` lights up the gap while "this gap" is said; the parts
are `answers` (all of them), `gap`, `code` and `page`. Cards count from 1 as the learner sees them:
text blocks up to the next heading, quiz or puzzle are one card. The lines every lesson uses, for a
`wrong` answer or a `hint`, have no card and are in `content/voices/every-lesson.json`.

Alto's words are in `voice/` itself. Another tutor who can talk has a folder named after him, as the
app names him: Joe's are in `voice/joe/01-<name>.json` and `content/voices/joe/every-lesson.json`,
with the same `slug` and `"tutor": "joe"`. Loading one tutor's words leaves the other's alone. A
lesson he has no words for works as before: he stands in the footer, silent.

The lesson file must name the voice by its slug. Load the words with their recordings, then import
the lesson.
For a lesson that is already live, choose the voice in Wagtail instead:

```bash
manage.py load_voice content/courses/html/voice/01-<name>.json <recordings> --dry-run
```

The recordings folder holds an MP3 file per line and beside each a `.json` with its `text`, `starts`
(when each character is said, in seconds), `duration` and `mouth` (how open and how round the mouth
is, 0 to 100, in turn, 30 times a second). The timings must be those of the finished file: a
recording that was slowed down needs its timings stretched too. Those of
lessons 1 to 29 are in `/Volumes/U34Bolt/learning_studio/keep/alto-voice/lesson-<number>/ready/`,
made by `prepare.py` two folders up. Joe's are in `keep/joe-voice/`, in `lesson-<number>/ready/` and
`every-lesson/ready/`.

When a card changes, the tutor stays quiet on it. `manage.py check_voices` lists those cards; write
and record the line again, then load the voice again.

### Puzzles

Write these fields as real JSON, not as a string: `solutions`, `alternative_solutions`,
`ai_hints`, `choices`, `ai_explanations`, `distractors`. All but `distractors`, which is a list,
are keyed by blank number.

```json
"template": "<{{BLANK_1}}>Sam's Bakery</{{BLANK_1}}>",
"solutions": {"1": "h1"},
"alternative_solutions": {"1": ["H1"]}
```

- `fill_blank_code` uses `{{BLANK_1}}`. The learner types; the answer must match exactly,
  capitals included.
- `multiple_choice_code` uses `{{CHOICE_1}}`, with `"choices": {"1": ["p", "h1"]}`. The solution
  must be one of the choices.
- `tap_build_code` uses `{{SLOT_1}}`. A solution is a list of tokens, spaces included:
  `{"1": ["<a ", "href="]}`. `distractors` is a list of extra tokens. No token may be empty or only spaces.

A picture shows in the page beside an HTML puzzle when its file is in
`frontend/public/lesson-pictures/`, and the code names it without a folder: `<img src="tree.jpg">`.

In every kind, the template may hold no other `{{`: not another kind's placeholder, not a
misspelt or unclosed one, and not code that really uses `{{`. In the two tapped kinds, no two
different tokens or choices may look the same once the spaces at their ends are gone, such as
`" in "` and `"in"`: the learner could not tell them apart.

Every placeholder needs an answer in `solutions` (and, for `CHOICE`, an entry in `choices`), and
every answer needs a placeholder. The importer and the dry run report a puzzle that breaks these
rules. The browser check covers the rest. HTML and CSS puzzles show the page as the learner works.

## Question pool

`pool/<chapter-key>.json` holds extra questions for a chapter. It is optional, one file per
chapter:

```json
{"cards": [{"type": "quiz", "question": "...", "options": ["a", "b"], "correct_answer": 0, "skill": "s"}]}
```

Cards are written as in a lesson, but only `quiz`, `fill_blank_code`, `multiple_choice_code` and
`tap_build_code`. Each has a `skill` of that chapter, not of an earlier one: practice asks by skill, so
a learner who has only done the earlier chapter would meet the card. Each file needs at least one
`quiz`. The cards need not end with one.

The pool is checked whenever the course is, dry run included, and makes no pages. Practice reads it
from the database, so once the course is imported, and again after its pool files change, run:

```bash
.venv/bin/python manage.py load_pool content/courses/<course>    # --dry-run to check only
```

A question is recognised by its type and its `question` or `title`. Edit anything else and learners'
history with it stays; reword it and it counts as a new question. Two cards of one type can't ask
in the same words. A question taken out of the files is retired: it is not asked again, and its
answers are kept.

## `work/`

`/build-course <language or course folder>` in Claude Code writes a course: it researches the
language, proposes an outline and a story world for the owner to approve, then plans, writes,
reviews, checks and imports one chapter at a time. It never publishes. `work/` is its record, and
is committed. The importer does not read it.

```
work/
  status.md                      where the course stands; every run starts here
  research.md                    what was read about the language, with links
  outline.md, story-bible.md     what the owner approves
  reviews/                       reviews of those two
  chapters/<chapter-key>/
    plan.md                      each lesson's idea, scenario, goal and cards
    reviews/                     reviews of the plan, the lessons and the pool, with the answers
    owner-notes.md               the owner's edits, and what was done for each
    report.md                    what the owner was told: drafts, screenshots, anything open
```

## Rich text

Allowed tags: `p`, `h2`, `h3`, `b`, `i`, `code`, `ul`, `ol`, `li`, `a`. Only `a` takes an
attribute, `href`, which must be an `http://` or `https://` address. Close every tag. To show a
tag as text, escape it: `&lt;h1&gt;`.

Every other field is plain text, where `<h1>` is written as it is.
