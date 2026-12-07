---
name: create-exercise
description: Write a new exercise, puzzle or quiz for a course and create it as a Wagtail page. Use when asked to add, draft or write a fill-in-the-blank exercise, a coding puzzle, a multiple-choice quiz or a multi-step exercise, or to check exercise data before it is entered in the Wagtail admin.
---

# Create an exercise

An exercise is a Wagtail page. You write it as a small JSON spec, check the spec, then create the page with the script next to this file. The script only ever adds one page; it never edits or deletes.

Do not create exercises with the management commands in `apps/blog/management/commands/`. They are old seed scripts, and one of them deletes content: `create_sample_exercises --delete` deletes every exercise whose title starts with "Sample".

## Which page type

What the React pages render decides this, not the list of choices on the model.

| The learner should… | Use | React route |
|---|---|---|
| fill blanks in one piece of code | `"page_type": "exercise"` (an `ExercisePage`, type `fill_blank`) | `/exercises/<slug>` |
| write or run code, answer a quiz, or work through several parts | `"page_type": "step_exercise"` (a `StepBasedExercisePage`) | `/step-exercises/<slug>` |

`/exercises/<slug>` gives full support only to `fill_blank`. A `coding` page shows its starter code in an editor that runs it but checks nothing; a `project` page shows only its description; a `multiple_choice` or `quiz` page asks the questions in its `question_data`. This skill's script still creates only `fill_blank` pages of this kind, so put other content in a step exercise; one step is fine.

## Steps

1. **Find the parent.** A fill-in-the-blank goes under a course or a lesson. A step exercise goes under a course only, because `LessonPage` accepts only `ExercisePage` children. You need the parent's slug. If there is no course yet, stop and ask; do not invent one.
2. **Write the spec** to a file outside the repository (the scratchpad), following the formats below.
3. **Check it:** `.venv/bin/python .claude/skills/create-exercise/exercise_tool.py check <spec.json>`. Fix every `ERROR`. Read each `note` and decide whether it is what you meant.
4. **Show the user the exercise** (the template, answers and hints, as the learner will meet them) and get their agreement before creating anything. Creating a page writes to a database.
5. **Create it:** `.venv/bin/python .claude/skills/create-exercise/exercise_tool.py create <spec.json>`. Add `--draft` to leave it unpublished. The script writes to the database that the Django settings point at, the local development one unless `DJANGO_SETTINGS_MODULE` says otherwise, and prints which. To put the same exercise on another site, give the user the spec and the field values to enter in the Wagtail admin; do not point the script at production yourself.
6. **Look at it** in the browser at the route the script prints (frontend on port 3000, backend on 8000). Fill the blanks with the answers and with a wrong answer.

## Fill-in-the-blank spec

```json
{
  "page_type": "exercise",
  "parent_slug": "python-basics",
  "title": "Store and print a name",
  "slug": "store-and-print-a-name",
  "difficulty": "easy",
  "points": 10,
  "description": "<p>Store a name in a variable, then print it.</p>",
  "template_code": "{{BLANK_1}} = \"Ada\"\n{{BLANK_2}}(name)\n",
  "solutions": {"1": "name", "2": "print"},
  "alternative_solutions": {},
  "progressive_hints": [
    {"level": 1, "type": "conceptual", "title": "Think about it",
     "content": "A variable is a name on the left of the equals sign.",
     "triggerTime": 45, "triggerAttempts": 2},
    {"level": 2, "type": "specific", "title": "Look at line 2",
     "content": "Line 2 uses a variable, so line 1 has to create it.",
     "triggerTime": 120, "triggerAttempts": 4}
  ]
}
```

Optional: `programming_language` (default `python`), `sequence_number`, `time_limit` (minutes), `max_attempts`, `code_editor_height`.

Rules the page imposes:

- **Blanks** are `{{BLANK_1}}`, `{{BLANK_2}}`, numbered from 1 without gaps. `solutions` has exactly one key per blank, and every value is a string: `"10"`, not `10`.
- **Answers are matched exactly**, after trimming spaces, and case matters. `Print` is wrong when the solution is `print`. Any other answer that should count goes in `alternative_solutions`, for example `{"2": ["'Ada'"]}` beside a solution of `"Ada"` in double quotes.
- **No wildcard strings.** A quoted solution such as `"Ada"` accepts only that string, so `'Ada'` is wrong unless it is listed as an alternative; the checker notes every quoted solution whose other quote style is missing. A "type any name" blank can't be written: make the blank something else, such as the function name.
- **Hints** have `level` 1, 2, 3 in order. Fill-in-the-blank and tap-to-build puzzles no longer show them: those get three hints generated from the answer, so write good `solutions` instead. Authored hints are shown only on `code` steps and quizzes, one per click; `triggerTime` and `triggerAttempts` are ignored and can be left out.
- **Answers are not secret.** The API sends `solutions` to the browser, where the checking happens. Do not put anything in an exercise that a learner must not be able to read.
- **Slugs** must differ from every other exercise on the site, not only from siblings: the API finds an exercise by slug alone.
- **Rich text** (`description`) is HTML limited to what the Wagtail editor keeps: paragraphs, bold, italic, headings, lists and links.

## Step exercise spec

```json
{
  "page_type": "step_exercise",
  "parent_slug": "python-basics",
  "title": "Lists, step by step",
  "slug": "lists-step-by-step",
  "difficulty": "easy",
  "estimated_time": 15,
  "steps": [
    {"title": "Run it", "exercise_type": "code", "points": 5,
     "description": "<p>Run the code and read the output.</p>",
     "template": "numbers = [1, 2, 3]\nprint(numbers)\n"},
    {"title": "Add an item", "exercise_type": "fill_blank", "points": 10,
     "description": "<p>Add 4 to the end of the list.</p>",
     "template": "numbers = [1, 2, 3]\nnumbers.{{BLANK_1}}(4)\n",
     "solutions": {"1": "append"},
     "hint": "The method name means 'add to the end'."},
    {"title": "Check yourself", "exercise_type": "multiple_choice", "points": 10,
     "description": "<p>One question.</p>",
     "quiz": {"questions": [
       {"id": 1, "question": "Which of these creates a list?",
        "options": ["[1, 2, 3]", "(1, 2, 3)", "{1, 2, 3}"],
        "correct": 0,
        "explanation": "Square brackets make a list; round ones make a tuple."}
     ]}}
  ]
}
```

Optional at the top level: `total_points` (default: the sum of the steps), `require_sequential` (default true), `sequence_number`, `completion_message` (rich text).

- Steps are numbered in the order you write them.
- A `code` step has optional starter code in `template` and nothing to check. Without a template it is a reading step.
- A `fill_blank` step follows the blank and answer rules above, `alternative_solutions` included.
- A `code` or quiz step can carry `progressive_hints` in the same shape as above. With them, the plain `hint` string is not shown; without them, `hint` is shown as plain text (as the one hint on a quiz step, under the code on a `code` step). A `fill_blank` step shows neither: it gets the generated hints.
- A `multiple_choice` or `quiz` step takes `quiz.questions`. `correct` is the position of the right option, counting from 0. This is not the `correct_answer` shape that `create_sample_exercises.py` writes into `question_data`.

## Writing a good one

- One idea per exercise. Blank out the thing being taught (the method name, the operator, the keyword), not text the learner would only copy.
- Two to five blanks. With the solutions filled in, the code must run; the check confirms that it is valid Python, and you should read it for sense.
- Write the hints so the first one names the idea, the second points at the place, and the last all but gives the answer. A hint never contains an answer word for word unless it is the last one.
- Wrong quiz options should each be a mistake a learner could really make, and the explanation should say why the right one is right.

## Inline exercises inside a lesson

`LessonPage.content` has its own `fill_blank_code` and `multiple_choice_code` blocks, which use the same `{{BLANK_N}}` format (and `{{CHOICE_N}}` for dropdowns) with the JSON held as text. This skill's script does not write those; add them in the Wagtail admin, and use `check` on an equivalent spec if you want the blanks and answers verified first.

All three lesson puzzle blocks (`fill_blank_code`, `multiple_choice_code`, `tap_build_code`) take an optional `expected_output`: what the finished code prints. Learners see it under the code as "It should print". It is plain text, shown and never run. Leave it out when the code prints nothing worth showing.

`tap_build_code` is the tap-to-build block: `template` with `{{SLOT_N}}` gaps, `solutions` as JSON like `{"1": ["i", " in ", "range(3)"]}` (tokens in order, spaces kept), optional `distractors` (a JSON list of wrong tokens) and `explanation`.
