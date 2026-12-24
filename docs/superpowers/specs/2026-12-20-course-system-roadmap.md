# Course system roadmap

Status: draft for the owner's approval, 2026-12-20. This is an overview: each
piece below gets its own design and approval before it is built.

## Intent

The owner wants beginner courses (first HTML) made by a guided, research-based
pipeline, and presented by an app that follows how people learn and what brings
them back, in the spirit of how Duolingo tracks progress, without its pressure
mechanics.

Owner's words, in short:

- Start from just the language: research it, break it into chapters, then build
  lessons chapter by chapter, with projects in between.
- Lessons are built around fictional scenarios where a simple code change saves
  the day, with puzzles and quiz questions; each chapter ends with a quiz.
  Projects are measured some other way.
- Concept cards (Visualize explainers) are generated at the end, from the final
  content.
- The owner's part is the end: approve the concept cards, check the puzzles
  visually, and make sure each lesson is right.
- The writing and checking is done by roles built on learning research ("actual
  science behind them"), which review each other's work.
- The app knows where each learner is weak and offers catch-up lessons as a
  suggestion.

Decided along the way: no up-front interviews (the pipeline proposes each
lesson's topic, scenario and goal itself); no LangGraph (the roles are Claude
Code skills and agents, and the course files are how they hand work on);
catch-up lessons draw on questions written and reviewed ahead of time, never
questions written live (the owner ruled on 2026-12-21 that the question pool
does not need their approval).

## Non-goals and anti-goals

- No hearts, lives or other mechanics that punish mistakes; no reminders that
  pull people back only to protect a streak.
- Nothing reaches learners unchecked: AI does not write questions live.
- Not a copy of Duolingo: its ideas on tracking and review, in this app's own
  design.

## The pieces, in build order

### 1. Chapters and skills

Courses get chapters; each chapter ends with a chapter quiz, replacing today's
"Final Assessment" title match in `WagtailLessonPage.jsx`. Each chapter has a
short list of skills, and every quiz question and puzzle is tagged with the
skill it tests. This is the data shape the other pieces fill and read.

Today: a course is a flat list of lesson pages (`CoursePage` → `LessonPage`);
lessons already have quiz, puzzle and concept cards, lesson points, and
per-card positions.

### 2. Course-building pipeline

Stage skills, chained by a guided `/build-course`:

1. Research the language and propose chapters with their skills (owner
   approves the outline).
2. Per chapter: propose each lesson's topic, scenario and goal; write the
   lessons; write a pool of tagged questions and puzzles, more than one lesson
   needs, so catch-up has material; write the chapter quiz.
3. Role reviews, each grounded in research written up as the skill's
   reference sheet with sources: curriculum design (backward design,
   prerequisites), scenarios (anchored instruction), lesson writing (cognitive
   load, worked examples, PRIMM, subgoal labels), questions and puzzles
   (retrieval practice, Parsons problems, misconception-based wrong answers,
   item-writing rules), and a simulated beginner who works every puzzle. A
   reviewer can send work back twice at most.
4. Suggest which ideas earn a concept card (Mayer's multimedia principles);
   the owner picks; cards are built as `content/concepts/README.md` describes.
5. Everything lands as Wagtail drafts for the owner's visual check; nothing is
   published by the pipeline.

Course sources live in the repo (`content/courses/<course>/`), like concept
sources. How they reach the site (owner's choice, 2026-12-20: script in,
browser checks):

- A management command creates the drafts, adding pages and never deleting,
  like the `create-exercise` skill. It runs the same validation the Wagtail
  editor runs (`LessonPageForm`, the StreamField block rules), so it cannot
  save what the editor would refuse.
- Playwright then checks every draft twice: as a learner (open the lesson in
  the app, step through every card, solve every puzzle and quiz with the
  right answers, confirm concept cards load) and as an editor (open the draft
  in Wagtail admin and save it unchanged). The learner run's screenshots go to
  the owner with the drafts.
- Later, when there is a live server: a one-way import of finished courses to
  production, which the owner runs; agents never write to production.

### 3. Tracking and catch-up

Per learner and skill, the app estimates mastery from each answer (Bayesian
knowledge tracing; pyBKT, MIT) and when the skill is due for review (FSRS,
MIT, Python and TypeScript versions). It suggests catch-up lessons built from
the tagged pool for weak or fading skills, and chapter quizzes draw on earlier
chapters' skills too. Built third: it needs real lessons and real answers.

### 4. Chapter projects

A brief and starter files that open in the project workspace between chapters,
with their own measure of success (to be designed). Today projects belong to
one learner and cannot be attached to a course.

## References

- Settles and Meeder, "A Trainable Spaced Repetition Model for Language
  Learning" (ACL 2016): Duolingo's half-life regression.
- Duolingo blog, "Learning how to help you learn: introducing Birdbrain".
- FSRS: github.com/open-spaced-repetition.
- pyBKT: Badrinath, Wang and Pardos (EDM 2021), arXiv 2105.00385.
