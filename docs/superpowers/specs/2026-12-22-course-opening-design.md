# How a course opens: design

Status: approved by the owner, 2026-12-22: the screens and behaviour first ("I like
it. We can work on the copy later."), then the wording the same day. The approved
words are the ones in use: the HTML course's in `content/courses/html/course.json`
and its lesson 1, and the app's in `tourCopy.ts`, `dashboardCopy.ts`,
`welcomeCopy.ts` and `ChapterIntro.tsx`. Where the text below differs, those files win.

## Intent

Owner, 2026-12-22, on the HTML course: "The way the course starts kinda irks me.
As a beginner this is not what I would expect. We need to welcome the user to
their first course and explain to them how everything works. Maybe a first run
tour with modals to explain things." And: "We also need to explain the course
before it begins. What to expect what we will cover and where to find your
results and tracked progress. Then the lesson and story can begin." Later
chapters "will only have what we will cover".

Today "Start course" opens lesson 1 at its title and a character's problem.
Nothing greets the learner, explains the controls or says what the course
covers, and no screen gathers their progress.

## Goals

1. A welcome before lesson 1: the course, what it covers, how it works, who is in it.
2. A first-run tour of the lesson screen, in small pop-ups over the real controls.
3. One "In this chapter" screen at the start of every chapter.
4. A progress page: the Dashboard, which today is one "Explore Courses" button.

Non-goals: weak-spot tracking, catch-up lessons and streaks (roadmap piece 3);
storing which answers were right; changing how points work; certificates.

Anti-goals: a wall of text before the first lesson; a tour that cannot be
skipped or that comes back uninvited; a promise the app does not keep.

## Approaches considered

**Where the welcome lives**

1. **Its own page, before lesson 1 (chosen).** Written once per course in
   `course.json` and drawn by the app. Lesson numbers and lesson 1 stay as they are.
2. A "lesson 0". Every lesson must end with a quiz and counts towards progress,
   so it would need a pointless question and would renumber every lesson.
3. More cards at the front of lesson 1. They would replay whenever the lesson is
   reopened and make a 7 minute lesson longer.

**How the tour works**

1. **Pop-ups when each thing first matters (chosen).** Three when lesson 1 opens,
   one at the first question, one at the first puzzle.
2. All five at once. Two would describe controls that are not on the screen yet.
3. A practice lesson. More to build and maintain, and it delays the real one.

## 1. The welcome

Route `/courses/<slug>/welcome`, full screen like a lesson, with Back, Next and
"Skip to lesson 1" on every screen. The last button starts lesson 1.

Like lessons, it needs sign-in. A learner who has finished no lesson and has no
saved place in the course is led to it from every way in: right after enrolling
(in place of today's browser alert), from "Start course", and from opening
lesson 1 directly. Opening any other lesson goes straight there. "Start lesson
1" and "Skip to lesson 1" also enrol a learner who is not enrolled, so their
course shows on the Dashboard, and are remembered on the enrolment, so the
welcome does not come back by itself, that day or later. While that is saved the
pressed button says "Opening lesson 1…"; after 5 seconds the lesson opens anyway.
If it was never saved, the welcome can be offered once more. A "How this course
works" link on the course page, for signed-in learners, opens it again at any
time. A course with no welcome behaves as it does today.

The screens come from a new optional `welcome` list in `course.json`, stored on
the course page. Each has a title and text, and may add one of: `chapters` (the
app lists the course's own chapters) or `people` (name, picture, one line). A
picture is a tutor character the app has, by its id (Alto's is `robot`). The importer checks all of it, and no
name is built into the app.

### The words for the HTML course

The first draft. The approved text is in `content/courses/html/course.json`.

1. **Welcome to your first website**
   Hello, and welcome! This course is for people who have never written code. If
   you can type and use a website, you know enough to start.
2. **What you will make**
   Web pages are written in a language called HTML. It tells the browser what
   each part of a page is, such as a heading, a paragraph or a picture.
   You start with plain text and finish with a small website of linked pages.
   Colours and layout come from another language, CSS, which is not part of this course.
3. **What we will cover** (`chapters`)
   There are nine chapters. Each lesson teaches one idea and takes about 5 to 8
   minutes. Every lesson ends with a question, and every chapter ends with a quiz.
4. **How it works**
   You read a little, then try it yourself.
   *Getting it wrong is fine.* A wrong answer costs nothing, and you can try again
   as often as you like.
   *Stop when you like.* Your place is saved when you leave.
   *See how you are doing.* The Dashboard, in the menu under your
   name, shows the lessons you have finished, your points and what comes next.
5. **Meet Maple Yard** (`people`)
   Maple Yard is a small place where four neighbours share one website. You have
   just joined them, and the website is your job.
   - Alto runs the kitchen.
   - Orb runs the workshop.
   - Shard runs the gallery.
   - Joe looks after the garden.

   None of them knows HTML. That is where you come in.

   Button: **Start lesson 1**

Lesson 1's opening then begins: "This is your first job on the Maple Yard
website. Alto runs the kitchen at the Yard, and his page has two notices: when
soup is served, and that anyone can sit at the long table all day." Alto's words
after it do not change.

Drawings of every screen: https://claude.ai/artifact/1kE6EGHA3BPFnQunwP3tEc

## 2. The tour

Belongs to the app, not to a course. It runs in the first lesson a learner opens,
whichever course that is. Each pop-up points at the real control, with the rest
of the screen dimmed. "Skip the tour" ends all of it for good.

| When | Points at | Words |
|---|---|---|
| Lesson opens | The dots | **One dot, one card.** A lesson is a few short cards. The dots show how far you have come. |
| Next | The tutor | **Stuck on a puzzle?** Press your tutor for a hint. |
| Next | The close button | **Leave when you like.** Your place is saved, so you can carry on later. |
| First quiz card | The answers | **Your first question.** Choose an answer and press Check. If it is not right, try again. |
| First puzzle card | The gaps | **Your first puzzle.** *Pieces:* Tap the pieces in the order they belong. *Choices:* Tap the right piece for each gap. *Typed:* Type what is missing in each gap. |

- Where the tutor is AI, the second pop-up reads: "**Stuck?** Ask your tutor. A
  question about a quiz or puzzle can take up to 2 points off it."
- Remembered on the account, in three parts: the opening three, the question and
  the puzzle. Each part shows once. If the first lesson has no puzzle, or the
  learner leaves early, the rest waits for the next lesson that needs it.
- Learners who had finished a lesson before this ships never see it.
- "Show the lesson tour again", on the Dashboard, brings it back. In a lesson
  resumed partway, the opening three come on the card it opens at.
- It works by keyboard and screen reader, moves focus into each pop-up and back,
  closes on Escape, fits a 320px screen and respects reduced motion.
- A pop-up whose control is missing is skipped, never shown pointing at nothing.

## 3. In this chapter

The first lesson of each chapter opens with one extra screen, before the lesson's
own: "Chapter 2: Lists", the chapter's description, "You will learn" and its
skill names, then Continue. All of it is already stored, so authors write
nothing new. It shows in chapter 1 too, after the welcome. A course without
chapters does not have it.

## 4. The Dashboard

One panel for each course the learner is enrolled in, latest activity first. A
course they have left is not shown; its progress is kept if they come back:

- title, "3 of 8 lessons done" with a bar, points earned, and **Continue** to the next lesson;
- the chapters, each with lessons done and whether its quiz is done;
- the skill names of chapters whose quiz is done, under "Skills practised".

With no courses it greets the learner and leads to the course list. Lessons that
are unpublished or private count nowhere. "Explore courses" stays.

One new signed-in endpoint returns only the learner's own data, with a query
count that does not grow with the number of courses, pinned by a test.

**What points can say.** The server does not know whether an answer was right:
the browser marks it. Points mean "finished", less any AI tutor help. In a free
course nothing is taken off, so every finished lesson gives full points. The
Dashboard therefore says "90 points", never "90 of 90", a percentage or a grade.
The lesson
screens' "You earned 90 of 90 points" becomes "You earned 90 points" in free
courses; courses with the AI tutor keep "of", where it means something. Real
results, such as which skills need practice, need piece 3, and this page is
where they will go.

## Later courses

`content/courses/README.md` and the course-outline skill gain the welcome, so
every new course's outline proposes one for the owner to approve. The skill
names no character.

## Order of work

1. Dashboard and its endpoint.
2. Welcome: course field, importer, page.
3. "In this chapter" and the tour.
4. The HTML course's words, in pull request 202, once 1 to 3 are merged and the
   owner has approved the exact text. Not part of the build plan.

1 to 3 are one pull request with one review.

## Left alone

- The user menu's Profile and Settings links lead to no page. Separate fix.
- Chapters 2 to 9 of the HTML course have no lessons yet. The welcome says nine,
  so the course should not be published until they exist or the words change.
- "Course Complete!" and the certificate appear after chapter 1. Already reported.

## Left to the builder

Component names, the shape of the stored welcome (it must be able to draw every
screen in the drawings), the pop-up positioning and the
endpoint's exact fields.
