Verdict: pass
| # | Where | Rule | What is wrong | Change to make |
|---|---|---|---|---|

Assumed: This is round 1, limited to what the reshape could break, since no item was reworded. I could not open the removed cards (no access to `main`), so what each one did is taken from `reshape.md` and the old card lists in `work/chapters/text-on-a-page/plan.md`. Card numbers below count screens in the new order, as `reshape.md` does. Tutor lines, films and reading text were left to the other reviewers.

Rules checked:
- QP-01 (no item rests on a removed or later card; details for the four points you named are below)
- QP-02
- QP-03
- QP-04
- QP-05 (lesson 1's first quiz has two options as an introducing item; the typed letter card and the typed both-tags card still ask for `p` without giving it)
- QP-06
- QP-07 (passes on the line: of 18 quizzes with three or more options, the right answer is third in 9, second in 5 and first in 4; 9 of 18 is not "more than half". Removing one more quiz whose answer is not third, or adding one whose answer is third, would fail it)
- QP-08
- QP-09
- QP-10
- QP-11
- QP-12
- QP-13
- QP-14 (lesson 1's first tap and its slash quiz give their answer; the typed card "Orb runs the workshop. Type the opening tag and the closing tag" still asks for `</p>` without giving it)
- QP-15 (not applicable: no pool file was given)

What QP-01 found on your four points:

1. **Answers resting on a removed or later card:** none.
   - Lesson 1's last quiz ("two sentences on two lines of code, with no tags") is still taught by the tap card "Alto's two notices run together", whose preview shows the lump before the gaps are filled.
   - Lesson 2's last quiz (the made-up `<h>`) never needed the removed tag-name card.
   - Lesson 8's closing-tags pick ("Close the heading and the paragraph in the kitchen's part") stands without the removed quiz before it.

2. **Moved items:**
   - **Lesson 3, pick puzzle (screen 2):** needs only that a closing tag is the same name with a slash, which lessons 1 and 2 taught (`</h1>` was picked and typed in lesson 2). The word "element" is not in its title or explanation.
   - **Lesson 3, first typed card (screen 4):** comes after the reading on elements and needs nothing from "Some missing tags do not show". The second typed card, whose hint does need that reading, is still after it.
   - **Lesson 5, quiz "Which words stand out on the page?" (screen 5):** only gained support by moving later, and the second reading card makes no other option defensible.
   - **Lesson 7, quiz "What does the stress in this sentence tell you?" (screen 6):** the same.
   - **Lesson 1, typed letter card (screen 5):** needs only cards 1 to 4. The two-paragraphs quiz after it rests on the tap card at screen 4, which is still before it.

3. **Too little practice for the quiz:** no rule fails, but two places are thinner than before.
   - **Stressed words:** lesson 8's only item for this skill has the learner type `<em>` and `</em>` whole. In lesson 7 they now type only the name `em`; the whole tags are read and tapped. It is still answerable: whole tags were typed for `p`, `h1` and `strong`, and "stress" in the title picks `em` over `strong`.
   - **Closing in order:** it is now practised only in lesson 6 (quiz, tap, typed, quiz). Lesson 8's typed card has the same form as lesson 6's. Its quiz puts `strong` inside an `h2`, which no kept card shows, but all three options share the heading and it needs only "last opened, first closed".

4. **Lesson 8, one real item for each skill:** all seven still have one.
   - `html-main-heading`: typed `h1`.
   - `html-paragraphs`: typed both tags, and the last quiz.
   - `html-close-elements`: the pick puzzle with two closing tags.
   - `html-section-headings`: typed `h2` and `h3`.
   - `html-important-words`: the tap puzzle with `strong`; it was the only one before the reshape too.
   - `html-stressed-words`: typed `<em>` and `</em>`.
   - `html-nest-elements`: the typed card and the quiz.

Files reviewed: /Users/williamtower/projects/learning_studio/content/courses/html/lessons/01-two-notices-in-one-lump.json, 02-what-is-this-page-called.json, 03-the-heading-that-would-not-stop.json, 04-which-part-belongs-where.json, 05-the-line-nobody-noticed.json, 06-tags-that-cross-over.json, 07-say-it-out-loud.json and 08-chapter-quiz-text-on-a-page.json in the same folder.
