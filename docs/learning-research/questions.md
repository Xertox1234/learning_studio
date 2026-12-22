# Question rules

For quiz cards, puzzles and the question pool. The [README](./README.md) explains the format and the evidence grades.

"The design document" below is [Course writing and reviewing skills: design](../superpowers/specs/2026-12-21-course-writing-skills-design.md). The card fields are described in [`content/courses/README.md`](../../content/courses/README.md).

**Names used here.** "Item" means any quiz card or puzzle. A "typed" puzzle is `fill_blank_code`, a "choice" puzzle is `multiple_choice_code` and a "tap" puzzle is `tap_build_code`. "Pieces" are the buttons a learner taps to fill a gap in a choice or tap puzzle.

**What the learner sees, and when.** The title, the code with its gaps, the pieces and any `expected_output` show from the start. After a wrong answer the app says "Not quite" and lets the learner try again. A quiz question and its options are plain text, and line breaks in them are lost, so code in a quiz must be short enough to read on one line (`QuizStep.tsx`, `step-player.css`). The explanation shows only once the answer is right (`StepFooter.tsx`). For a typed puzzle that text is `ai_hints`, for a choice puzzle `ai_explanations`, and for a quiz or tap puzzle `explanation` (`parse.ts`, `QuizStep.tsx`).

**Other sheets.** Which skills get a question is a matter for [`curriculum.md`](./curriculum.md) (CU-12). When to use an easier or harder puzzle is in [`lesson-writing.md`](./lesson-writing.md) (LW-03).

### QP-01 Every new idea is practised, and each item tests its own skill
**Do:** After a lesson explains its new idea, make the learner recall it or use it. In every item, ask for something that needs the tagged skill, plus only skills taught earlier.  
**Fail it when:** A lesson with a new idea has no quiz or puzzle, after the explanation, that makes the learner recall or use that idea. Fail an item when it can be answered without the tagged skill, for example by remembering a detail of the story, or it also needs something that no lesson so far has taught.  
**Why:** Bringing an idea back to mind helps people remember it. In one study, a multiple-choice quiz on facts clearly helped people recall them later. An expert panel rated the evidence for quizzing "strong". One study it describes shows a limit: a month later, both kinds of quiz had beaten no quiz, but only short written answers had also beaten more study of the same facts. So a typed puzzle is worth having beside a quiz. These studies are about facts and course content, not code. This rule looks at each lesson; CU-12 asks the chapter quiz to cover every skill. An item that tests something else gives no practice in its skill. Matching each question to the content it is meant to test is practice advice from a guide to writing test questions.  
**Source:** Moreno, Martínez and Muñiz (2015), Guidelines Based on Validity Criteria for the Development of Multiple Choice Items (guideline 4), <https://www.psicothema.com/pdf/4279.pdf>; Pashler and others (2007), Organizing Instruction and Study to Improve Student Learning (recommendation 5b and the notes on its evidence), <https://ies.ed.gov/ncee/WWC/Docs/PracticeGuide/20072004.pdf>; Roediger and Marsh (2005), The Positive and Negative Consequences of Multiple-Choice Testing (abstract read), <https://eric.ed.gov/?id=EJ734731>

### QP-02 A quiz has exactly one answer you can defend
**Do:** Try to argue for each wrong option. If a fair person could agree with you, change the option or the question.  
**Fail it when:** A second option is also right, is right in some browsers or situations the question does not rule out, or overlaps with the right one, or no option is fully right.  
**Why:** The app accepts one option and marks every other one wrong, so a learner with a good reason is told "Not quite". Options that do not overlap, with one correct answer, are also practice advice from the guide.  
**Source:** [`QuizStep.tsx`](../../frontend/src/components/step-player/QuizStep.tsx); Moreno, Martínez and Muñiz (2015), Guidelines Based on Validity Criteria for the Development of Multiple Choice Items (guidelines 8 and 9), <https://www.psicothema.com/pdf/4279.pdf>

### QP-03 The question makes sense before the options are read
**Do:** Put the whole problem in the question, and ask what is true instead of what is not.  
**Fail it when:** The question is only "Which of these is correct?" or the like, so its topic appears only in the options, or it turns on "not" or "except" when a positive question would test the same thing.  
**Why:** A learner who misreads the question gets it wrong for the wrong reason. This is practice advice: the guide's authors say that most such rules come from common sense and experience, not from studies.  
**Source:** Moreno, Martínez and Muñiz (2015), Guidelines Based on Validity Criteria for the Development of Multiple Choice Items (introduction and guidelines 5 and 7), <https://www.psicothema.com/pdf/4279.pdf>

### QP-04 Wrong options come from mistakes beginners make
**Do:** Build each wrong option from a real mix-up, such as a missing `/` in the closing tag or a tag that does a similar job. Be ready to say which mistake it stands for.  
**Fail it when:** A wrong option is a joke, has nothing to do with the question, or is one you cannot link to a mistake that a beginner would make.  
**Why:** In two experiments with 28 and 96 people at American universities, close wrong options also helped people remember the facts behind those options. Wrong options that were easier to rule out did not. For the question itself, both kinds helped compared with no quiz, and in the first experiment the easier options scored higher (45% against 37%). There is a risk too: another study found that reading more wrong options made people more likely to give them as answers later, which is one reason for QP-13. The evidence is mixed, and it is about facts, not code.  
**Source:** Little and Bjork (2015), Optimizing Multiple-Choice Tests as Tools for Learning (abstract, the "Participants and design" and results sections of both experiments, and general discussion), <https://bjorklab.psych.ucla.edu/wp-content/uploads/sites/13/2017/01/LittleBjorkMC2014.pdf>; Roediger and Marsh (2005), The Positive and Negative Consequences of Multiple-Choice Testing (abstract read), <https://eric.ed.gov/?id=EJ734731>; Moreno, Martínez and Muñiz (2015), Guidelines Based on Validity Criteria for the Development of Multiple Choice Items (guideline 7), <https://www.psicothema.com/pdf/4279.pdf>

### QP-05 Three good options are enough
**Do:** Write three options. Add a fourth only if it stands for another real mistake.  
**Fail it when:** A quiz has more than four options, or has only two although a third likely mistake exists.  
**Why:** A review of 80 years of research found that questions with three options work as well in tests as those with four or five, and take less time. The evidence is strong for tests. It measured the quality of test scores, not how much people learned, and the limit of four is our own.  
**Source:** Rodriguez (2005), Three Options Are Optimal for Multiple-Choice Items: A Meta-Analysis of 80 Years of Research (abstract read), <https://eric.ed.gov/?id=EJ718250>

### QP-06 The right option does not stand out
**Do:** Make the options alike in length, detail and grammar. Read them as a learner who does not know the answer and is looking for a clue.  
**Fail it when:** The right option is clearly longer or more detailed than the others, or is the only one that fits the question's grammar or repeats its key word. Fail it too when an option is "all of the above" or "none of the above".  
**Why:** A learner who can spot the answer from its shape has not used the skill. This is practice advice with little testing behind it. One study of 285 questions from an accountancy exam found support for only one of the seven common rules it looked at, and it had too few questions with "all of the above" to judge that rule.  
**Source:** Moreno, Martínez and Muñiz (2015), Guidelines Based on Validity Criteria for the Development of Multiple Choice Items (guideline 9), <https://www.psicothema.com/pdf/4279.pdf>; Sireci, Wiley and Keller (1998), An Empirical Evaluation of Selected Multiple-Choice Item Writing Guidelines (abstract read), <https://eric.ed.gov/?id=ED428122>

### QP-07 The right answer's position varies
**Do:** Spread the right answers over all the positions across a chapter's quizzes, and do the same in its pool file. Check by listing the `correct_answer` values.  
**Fail it when:** Among the quizzes with three or more options in one chapter's lessons, or in one pool file, the right answer is in the same position in more than half. Apply this only when there are at least four such quizzes. With two or three, fail it when all of them share one position.  
**Why:** The app shows quiz options in the order they are written and never shuffles them, so a habit of the writer becomes a pattern that learners can use. Writers do have such a habit: a study found that people writing a single question put the right answer in the middle up to three or four times as often as at the ends. In real tests the habit almost disappeared, because the writers balanced the positions on purpose, which is what this rule asks for. The harm in a small test is less certain. A study of one university class test found no clear difference in scores between three ways of placing the answers. The number in the failure test is our own.  
**Source:** [`QuizStep.tsx`](../../frontend/src/components/step-player/QuizStep.tsx); Attali and Bar-Hillel (2003), Guess Where: The Position of Correct Answers in Multiple-Choice Test Items as a Psychometric Variable (abstract read), <https://www.nite.org.il/wp-content/uploads/2018/06/e286_abstract.pdf>; Joseph (2010), The Impact of Student Ability and Method for Varying the Position of Correct Answers in Classroom Multiple-Choice Tests (abstract read), <https://eric.ed.gov/?id=ED521909>

### QP-08 Extra pieces are few, and each is a real mistake
**Do:** If a tap puzzle has extra pieces, use one to three, each a close rival of a right piece, such as `src=` beside `href=`. In a choice puzzle, give each gap about three choices, as in a quiz (QP-05).  
**Fail it when:** An extra piece in a tap puzzle, or a wrong choice in a choice puzzle, is one that no beginner would try. Fail it too when a tap puzzle has more than three extra pieces, or one gap of a choice puzzle has more than four choices.  
**Why:** The evidence is mixed, and it comes from programming students putting blocks of code in order, not from filling gaps in HTML. In a trial reported in 2024, students who practised with wrong blocks scored 11 percentage points higher straight afterwards. A week later the 10-point lead was no longer statistically certain. Interviews suggested that it helped to have each wrong block grouped with its right one. An earlier study, as described in a 2022 review, found that extra pieces made learning less efficient, but it tried only one kind. The review also warns that many extra pieces mixed in at random can overwhelm students, and advises showing each one beside its right piece. Our app cannot do that, because it mixes all the pieces, so we keep them few. Both limits are our own.  
**Source:** Smith and others (2024), Distractors Make You Pay Attention: Investigating the Learning Outcomes of Including Distractor Blocks in Parsons Problems (abstract read), <https://icer2024.acm.org/details/icer-2024-papers/24/Distractors-Make-You-Pay-Attention-Investigating-the-Learning-Outcomes-of-Including->; Ericson and others (2022), Parsons Problems and Beyond: Systematic Literature Review and Empirical Study Designs (abstract and parts of sections 2, 4 and 5), <https://acris.aalto.fi/ws/portalfiles/portal/131069230/Parsons_Problems_and_Beyond_-_Systematic_Literature_Review_and_Empirical_Study_Designs_.pdf>; [`parse.ts`](../../frontend/src/components/puzzle/parse.ts)

### QP-09 No two pieces look the same but count as different
**Do:** Compare the pieces with the spaces at their ends removed. Write a repeated piece the same way each time, spaces included.  
**Fail it when:** Two pieces in one puzzle differ only in the spaces at the start or end, such as `"<a "` and `"<a"`.  
**Why:** This is an app rule. The app shows each piece without the spaces at its ends but compares the full text, so the learner sees two equal buttons and only one is accepted. Two pieces with exactly the same text are fine, because either one is accepted.  
**Source:** [`TokenBank.tsx`](../../frontend/src/components/puzzle/TokenBank.tsx), [`grade.ts`](../../frontend/src/components/puzzle/grade.ts)

### QP-10 The pieces fit together in only one right way
**Do:** Try every sensible order of the pieces, and try each piece in every gap. If two ways work, join pieces, move one into the given code or say in the title which order you want. Then read the title alone, and check that no wrong piece also does what it asks.  
**Fail it when:** Another order gives code that works just as well, such as two attributes that could swap places, or a choice that belongs to one gap would also be right in another gap. Fail it too when a wrong piece also does what the title asks, such as `h1` when the title only asks for each day on its own line.  
**Why:** This is an app rule. A choice or tap puzzle accepts one order of pieces for each gap, and these puzzles have no field for other right answers. A choice puzzle also puts the choices of all its gaps into one shared set, so the learner can try any piece in any gap.  
**Source:** [`grade.ts`](../../frontend/src/components/puzzle/grade.ts), [`parse.ts`](../../frontend/src/components/puzzle/parse.ts)

### QP-11 A typed gap accepts every reasonable spelling
**Do:** Put the usual spelling in `solutions`, because the app's own hints show that one. Put every other right way to type it in `alternative_solutions`. For HTML, think of capitals (`h1`, `H1`), and of double, single or no quotes when the gap includes them. If the list grows long, make the gap smaller or use a tap puzzle.  
**Fail it when:** You can type an answer that is correct for the code and the task, that a beginner might well type, and that is in neither field.  
**Why:** This is an app rule. The app removes spaces at the ends of what was typed and then compares it exactly, so capitals and spaces in the middle count. The HTML standard is more relaxed: tag names may be in any mix of capitals, and an attribute value may have double quotes, single quotes or, if it contains no spaces or certain signs, none.  
**Source:** [`grade.ts`](../../frontend/src/components/puzzle/grade.ts), [`parse.ts`](../../frontend/src/components/puzzle/parse.ts); WHATWG (read 2026), HTML Standard: The HTML syntax, <https://html.spec.whatwg.org/multipage/syntax.html>

### QP-12 The puzzle works with the live preview beside it
**Do:** Remember that an HTML or CSS puzzle shows the page beside the code from the start and updates it with every change, before the learner presses Check. Ask "what will the page show?" in a quiz, where there is no preview.  
**Fail it when:** An HTML or CSS puzzle asks the learner to predict what the page will show, or tells them to look for a change that the preview cannot show, such as where a link leads or a CSS rule for something that is not on the sample page. Fail it too when an HTML or CSS puzzle has `expected_output`, because the app labels it "It should print" ("Expected" on a narrow screen), which fits a program and not a page.  
**Why:** This is an app rule. An HTML preview shows the learner's code, with empty gaps left empty. A CSS preview always styles the same small sample: a heading, a paragraph with a link, and a button. Scripts do not run in either. Puzzles in other languages have no preview.  
**Source:** [`ResultPreview.tsx`](../../frontend/src/components/puzzle/ResultPreview.tsx), [`PuzzleCard.tsx`](../../frontend/src/components/puzzle/PuzzleCard.tsx), [`OutputStrip.tsx`](../../frontend/src/components/puzzle/OutputStrip.tsx)

### QP-13 The explanation says why, for the right answer and the tempting wrong one
**Do:** Say why the right answer works. Then name the wrong option or piece that a beginner is most likely to pick, and say what is wrong with it.  
**Fail it when:** An item has no explanation, or the explanation only repeats the answer ("Correct, it is `h1`"). For a quiz, or a puzzle with wrong pieces, also fail it when it does not deal with the most tempting wrong one.  
**Why:** The explanation shows only after the right answer, so it is the one chance to clear up a wrong guess. In a review of 40 studies of computer-based learning, explanations helped more than showing the right answer, and much more than only saying right or wrong. The evidence is mixed on when: in two experiments, explanations beat the plain answer on new questions but not on repeated ones. Covering the tempting wrong option is our own step.  
**Source:** [`StepFooter.tsx`](../../frontend/src/components/step-player/StepFooter.tsx); Van der Kleij, Feskens and Eggen (2015), Effects of Feedback in a Computer-Based Learning Environment on Students' Learning Outcomes: A Meta-Analysis (abstract read), <https://eric.ed.gov/?id=EJ1081708>; Butler, Godbole and Marsh (2013), Explanation Feedback Is Better than Correct Answer Feedback for Promoting Transfer of Learning (abstract read), <https://eric.ed.gov/?id=EJ1007933>

### QP-14 The answer cannot be copied from the card
**Do:** Let a hint say what the missing code has to do, or where the learner met it. Read the title, the given code and any `expected_output` with the answer in mind. In `ai_hints`, write the reason (QP-13), not a clue, because the app shows that text only after the right answer.  
**Fail it when:** The learner could copy the answer from the title, the question, the given code, `expected_output` or a hint in an `interactive_exercise` without using the skill, such as a visible `</h1>` when the gap is only the tag name `h1`. These are fine: a quiz that shows code and asks what it does or displays, even though the answer is in the code; a visible closing tag when the gap also asks for something the closing tag does not show, such as an attribute, or when matching the two tags is the skill; and an `ai_hints` note that names the answer.  
**Why:** This is partly an app rule and partly our own choice. All of these can be read before the learner has solved anything, so an answer that can be copied from one of them ends the exercise. Finding the answer in shown code by reading it is different: that is the skill LW-04 asks for. For a puzzle, the app makes the hints itself, and the last one fills in the answer. The writer has no control over those.  
**Source:** [`WagtailLessonPage.jsx`](../../frontend/src/pages/WagtailLessonPage.jsx), [`PuzzleCard.tsx`](../../frontend/src/components/puzzle/PuzzleCard.tsx), [`parse.ts`](../../frontend/src/components/puzzle/parse.ts), [`hints.ts`](../../frontend/src/components/puzzle/hints.ts)

### QP-15 A pool item stands alone
**Do:** Put everything the learner needs into the item itself: the code, what the page is for and what is wanted. A character may appear if the item says all that matters about them.  
**Fail it when:** A pool item depends on a lesson's plot, page or example ("fix the page from before"), or on another item in the pool.  
**Why:** This is a product decision: the pool is for catch-up, where an item can appear long after its lesson, or without it. Keeping questions independent of each other is also practice advice from the guide. SC-11 asks the same of whole lessons.  
**Source:** The design document (proposal 2, "The shape of a course" and "Pool"); Moreno, Martínez and Muñiz (2015), Guidelines Based on Validity Criteria for the Development of Multiple Choice Items (guideline 6), <https://www.psicothema.com/pdf/4279.pdf>
