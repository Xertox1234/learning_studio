# Lesson writing rules

For lesson text and examples. The [README](./README.md) explains the format and the evidence grades.

"The design document" below is [Course writing and reviewing skills: design](../superpowers/specs/2026-12-21-course-writing-skills-design.md).

**What a learner sees as one screen.** The app joins text, code, callouts and other reading cards into one screen. A new screen starts at a heading, a quiz, a puzzle or a concept card (`lessonCards.ts`). The lesson's title and `intro` are an opening screen of their own, before the first card. A lesson has no back button (`StepPlayer.tsx`). "Screen" in these rules means that joined screen, and "card" means one entry in the lesson file.

**Lessons with no new idea.** A chapter quiz, or a lesson that joins ideas already taught, has no new idea of its own. LW-01, LW-03 and LW-04 do not apply to it.

**Where the teaching goes.** Most screens are tasks (LW-15), so most teaching is in a task's own title or question, in what the page beside a puzzle shows, and in the explanation after the right answer. A typed puzzle has no field called `explanation`: its `ai_hints` are shown after the right answer and do the same job, so "explanation" in these rules includes them. An "introducing item" is the first quiz or puzzle in its lesson to use a new piece of code, and it says in its own title or question what that piece does.

**Other sheets.** [`curriculum.md`](./curriculum.md) covers one idea per lesson (CU-06), length (CU-08) and reading before writing (CU-09). [`scenarios.md`](./scenarios.md) covers the story, including details to cut (SC-04) and saying the rule without the story (SC-08). [`questions.md`](./questions.md) covers the quizzes and puzzles themselves.

### LW-01 Show it done before asking for it
**Do:** Before the learner has to produce the new code alone, let them meet it complete and say what each new part does. A guided build does this without a reading screen: a tap puzzle with no wrong pieces, whose title gives each piece's order and whose title or explanation says what it is for, leaves a finished example on the screen. So does a quiz that says what the code does and shows it complete among its options.  
**Fail it when:** A puzzle asks for a kind of code that no earlier card in this lesson, and no earlier lesson, has shown complete, and the puzzle is not itself a guided build. Fail it too when neither the title nor the explanation of a guided build says what its new pieces are for.  
**Why:** Studying worked examples gave a medium gain in a review of 55 mathematics studies, from primary school to college. In a study of 10- to 14-year-olds, seeing the example before the problem helped with material whose parts depend on each other, especially for beginners. With simpler material and learners who knew more, the order made no difference. The evidence is mixed in our terms, because all of it is from other subjects. Letting a guided build stand in for a finished example is a product decision, not something these studies tested.  
**Source:** The owner's later decisions ([README](./README.md)); Barbieri and others (2023), A Meta-Analysis of the Worked Examples Effect on Mathematics Performance (abstract read), <https://eric.ed.gov/?id=EJ1364058>; Chen, Retnowati and Kalyuga (2020), Element Interactivity as a Factor Influencing the Effectiveness of Worked Example-Problem Solving and Problem Solving-Worked Example Sequences (abstract read), <https://eric.ed.gov/?id=EJ1257380>

### LW-02 Examples are right, and broken code is marked as broken
**Do:** Make every example code that the learner could copy into a real page. When you show a mistake, such as the character's broken page, say that it is broken and let the learner see or build the correct version.  
**Fail it when:** An example contains a mistake that the text does not point out, or the lesson shows broken code and never shows or asks for the correct version.  
**Why:** In the review of mathematics studies, correct examples used alone brought larger gains than wrong examples, or a mix of right and wrong ones. The evidence is mixed in our terms: it is about mathematics, and it does not say that wrong examples do harm. Marking the mistake is our own step from there.  
**Source:** Barbieri and others (2023), A Meta-Analysis of the Worked Examples Effect on Mathematics Performance (abstract read), <https://eric.ed.gov/?id=EJ1364058>

### LW-03 Take the help away a little at a time
**Do:** Once the learner has met the code (LW-01), start with the most help: let the learner choose or tap the new code, or type one small part of it. In later puzzles, let them type what they tapped before, or leave out more.  
**Fail it when:** A later puzzle on the new idea gives more help than an earlier one that asks for the same kind of code: it goes from typing back to choosing or tapping, or it keeps the same kind of puzzle and leaves out less. Fail it too when the first puzzle makes the learner type a whole line, a whole element or a whole opening tag with its attribute. Typing only a tag name or an attribute name is fine as a first puzzle, and so is tapping a whole tag together and then typing one part of it. Typing ordinary page text or a file's name is not typing the new code, so tapping may follow it. Among tap puzzles, smaller pieces, more gaps and wrong pieces each mean less help; do not fail one that gives less help in one of these ways and more in another.  
**Why:** In three small studies of school and college students, removing worked steps bit by bit helped more than pairs of examples and problems. The gain showed on problems like the ones practised; for quite different problems the result was unclear. A later pair of experiments added questions about the principle behind each step and found gains on both kinds of problem. We do not ask for such questions here, because the review under LW-01 found smaller gains when examples came with prompts to explain them. The evidence is mixed in our terms: the first three studies are small, and the summaries we read do not mention programming. Counting choosing and tapping as more help than typing is our own step.  
**Source:** Renkl and others (2002), From Example Study to Problem Solving: Smooth Transitions Help Learning (abstract read), <https://eric.ed.gov/?id=EJ658398>; Atkinson, Renkl and Merrill (2003), Transitioning from Studying Examples to Solving Problems (abstract read), <https://eric.ed.gov/?id=EJ678596>

### LW-04 Ask what the code does, not only for code
**Do:** Include at least one question where the learner reads code and works out what the page will show, or what one part of the code does. Before you ask what a page will show, let the learner see that effect: in the page beside an earlier puzzle, or in an example. Say in words what they saw, in that puzzle's explanation.  
**Fail it when:** A lesson with a new idea has no quiz or puzzle that asks the learner to work something out from code they are shown. Fail it too when a question asks what the page will show, and nothing earlier has both shown that effect and put it in words.  
**Why:** Predicting what a program does is the first step of the PRIMM method. In a study of 493 pupils aged 11 to 14, classes taught with PRIMM did better on a test than a control group. The evidence is mixed in our terms: the study tested the whole method with teachers and class discussion, not this step alone. The method's guide also advises against marking the prediction. A quiz here can be tried again until it is right, which keeps it low in stakes. Seeing the effect first is a product decision: the owner found a question in lesson 1 whose answer had only been told, in one sentence among others. The words are needed because not everyone can see the page.  
**Source:** The owner's later decisions ([README](./README.md)); Sentance, Waite and Kallia (2019), Teaching Computer Programming with PRIMM: A Sociocultural Perspective (abstract read), <https://eric.ed.gov/?id=EJ1217966>; Raspberry Pi Foundation (read 2026), Using PRIMM to Structure Programming Lessons, <https://static.raspberrypi.org/files/curriculum/quickreads/11-Pedagogy_Summary_PRIMM_V4_2023.pdf>

### LW-05 Say what each step is for
**Do:** When code is built in several steps, give each step a short label that says its purpose, such as "say where the link goes". Use the same label when the step comes up again.  
**Fail it when:** The text walks through three or more steps and only says what to type, not what each step achieves, or the same step has different labels in one lesson.  
**Why:** Labels like these help beginners see the parts of a procedure. In a semester-long programming course with 265 students, the group taught with them did better on quizzes, and fewer dropped out or failed. Their exam scores were not better on average. The evidence is mixed: it is one course at one level.  
**Source:** Margulieux, Morrison and Decker (2020), Reducing Withdrawal and Failure Rates in Introductory Programming with Subgoal Labeled Worked Examples (abstract read), <https://eric.ed.gov/?id=EJ1253101>

### LW-06 Keep the words and the code they explain on one screen
**Do:** Put the explanation on the same screen as the code, as close to it as you can. If a later screen needs the code, show it again.  
**Fail it when:** The text or a question depends on code that is only on an earlier screen, such as "look at the example above" when a heading, quiz, puzzle or concept card comes in between.  
**Why:** A lesson has no back button, so the learner cannot look at an earlier screen again while working. That part is an app rule. A review of 58 comparisons found clear gains when related words and pictures were close together. The evidence is mixed in our terms: it is about pictures rather than code, and some single studies, including one of 146 students, found no difference.  
**Source:** [`StepPlayer.tsx`](../../frontend/src/components/step-player/StepPlayer.tsx); Schroeder and Cenkci (2018), Spatial Contiguity and Spatial Split-Attention Effects in Multimedia Learning Environments: A Meta-Analysis (abstract read), <https://eric.ed.gov/?id=EJ1186641>; Zhang, de Koning and Paas (2024), Does Presentation Size of Instructional Materials Influence the Split-Attention Effect? (abstract read), <https://eric.ed.gov/?id=EJ1436677>

### LW-07 Each screen makes one point
**Do:** Let each task bring in one thing. Where there are reading cards, put a heading card where a new point starts, because that is what starts a new screen, and keep an example and its explanation together.  
**Fail it when:** A run of reading cards with no heading, quiz, puzzle or concept card between them makes two points that could stand apart, a quiz or puzzle brings in two new pieces of code that could have come one at a time, or a heading has nothing under it before the next heading, quiz, puzzle or concept card.  
**Why:** How the app joins cards is an app rule. In a study of 165 students learning from texts and pictures, cutting the text into parts was the main reason that some groups remembered more. It did not help them understand more, so the evidence is mixed.  
**Source:** [`lessonCards.ts`](../../frontend/src/components/step-player/lessonCards.ts); Florax and Ploetzner (2010), What Contributes to the Split-Attention Effect? (abstract read), <https://eric.ed.gov/?id=EJ872944>

### LW-08 One idea in a sentence, one topic in a paragraph
**Do:** Split a sentence that carries two ideas. Keep paragraphs short, and open each with its main point.  
**Fail it when:** A sentence has to be read twice because it holds two or more separate ideas or conditions, or a paragraph covers two topics or runs past 150 words.  
**Why:** This is practice advice from the United States government's plain language guide. It advises at most 150 words for a paragraph and never more than 250; we use the lower number. Most of our paragraphs should be far shorter, because a screen makes one point (LW-07). The guide sets no word limit for a sentence, so neither do we.  
**Source:** Digital.gov (read 2026), Plain Language Guide: Clear and short, <https://digital.gov/guides/plain-language/writing/clear-short>

### LW-09 Explain a technical word once, then keep using it
**Do:** Say what a new technical word means where it first appears, in everyday words. After that, always use the same word for the same thing.  
**Fail it when:** A technical word that no earlier lesson has explained appears without its meaning beside it, or one thing goes by two names, such as "tag" and "element", without the lesson explaining the difference. A newcomer can use a computer and the web, so these are not technical words: browser, website, web page, a link you click, type, press. Words about code are, such as tag or attribute. For any other word, ask: would someone who uses a computer and the web, but has never seen code, have met it, with this meaning? If not, it is technical. The course's outline can add to or take from what the learner knows, but only where it says so (CU-05).  
**Why:** A beginner cannot tell whether a second name means a second thing. This is practice advice: the plain language guide says to keep the technical words you need, define them where they are used and not swap in other words for variety. What a newcomer is taken to know is our own decision, not a finding.  
**Source:** Digital.gov (read 2026), Plain Language Guide: Avoid jargon, <https://digital.gov/guides/plain-language/principles/avoid-jargon>, and Short and simple, <https://digital.gov/guides/plain-language/principles/short-simple>

### LW-10 Talk to the learner as "you"
**Do:** Write explanations and instructions to the learner, in a friendly, everyday voice. Say who does what.  
**Fail it when:** An instruction is addressed to nobody or to a third person ("the student should add", "a tag must be added"), so the learner has to work out that it is for them.  
**Why:** A review that pooled many studies found that a conversational style, which includes speaking to the learner directly, helped people remember and use what they read. The evidence is mixed: the style did not make lessons more interesting, and the gains were small and uncertain in studies longer than 35 minutes. Our lessons are much shorter than that.  
**Source:** Ginns, Martin and Marsh (2013), Designing Instructional Text in a Conversational Style: A Meta-Analysis (abstract read), <https://eric.ed.gov/?id=EJ1036785>

### LW-11 Cut every sentence that does no work
**Do:** Start with the problem or the idea. Read each sentence and ask what the learner would lose without it.  
**Fail it when:** You can name a sentence that could go without losing anything about the idea, the code, the task or the story. Look for announcements ("In this lesson we will learn"), claims of importance ("HTML is a powerful tool"), a last line that repeats the paragraph, and pairs or threes of words that mean the same.  
**Why:** No filler is a product decision. There is some support for it: in experiments with a lesson on ocean waves, students given a shorter version solved new problems better than those given one with added formulas. That shows harm from extra detail, not from empty phrases. The plain language guide advises cutting words that repeat a meaning. Claims of importance are on a list of signs of AI writing kept by Wikipedia's editors, who warn that people write this way too. The list gives restating the main point at the end of a paragraph as a habit of older AI models, now much rarer. Announcements are named in our design document. Fail the empty sentence, never the suspicion that a machine wrote it.  
**Source:** The design document (anti-goals); Mayer and Jackson (2005), The Case for Coherence in Scientific Explanations (abstract read), <https://eric.ed.gov/?id=EJ689020>; Digital.gov (read 2026), Plain Language Guide: Short and simple, <https://digital.gov/guides/plain-language/principles/short-simple>; Wikipedia editors (read 2026), Signs of AI writing, <https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing>

### LW-12 Say what was done well, or say nothing
**Do:** When the text reacts to the learner's work, name what the code now does, such as "The page has a title now". A short word of praise may go in front of it.  
**Fail it when:** Praise stands alone and would fit any lesson and any answer ("Great job!", "You're doing amazing!").  
**Why:** Keeping out generic praise is a product decision. A review of 435 studies points the same way: feedback that carried a lot of information went with much larger gains than plain rewards and punishments. That review did not measure praise itself.  
**Source:** The design document (anti-goals); Wisniewski, Zierer and Hattie (2020), The Power of Feedback Revisited: A Meta-Analysis of Educational Feedback Research (results on types of feedback, and the discussion), <https://www.frontiersin.org/articles/10.3389/fpsyg.2019.03087/full>

### LW-13 Never tell the learner that it is easy
**Do:** Give the instruction and leave out how hard it is.  
**Fail it when:** The text calls a step or an idea easy, simple, quick or obvious, or uses "simply" or "just" to play down something the learner has to do. "Just" meaning "only" or "a moment ago" is fine.  
**Why:** Someone who is stuck on an "easy" step may decide that the fault is theirs. That reason is ours. The rule is practice advice: Google's style guide for technical writers tells them to leave such words out of instructions, though it does not mention "just".  
**Source:** Google (read 2026), Google developer documentation style guide: Voice and tone, <https://developers.google.com/style/tone>

### LW-14 A callout holds one thing worth stopping for
**Do:** Use a callout for one short point that the learner should not miss, and choose the type that fits: `info` for background, `tip` for a better way, `warning` for a common mistake, `danger` for something that loses work or harms the site or its visitors.  
**Fail it when:** A callout repeats the text beside it, its type does not fit what it says, one screen has more than one callout, or the new idea is explained only in a callout.  
**Why:** A review of 29 experiments found that cues pointing to the important parts of a lesson helped learning, with effects from small to large. The evidence is mixed for this rule: the review covers many kinds of cue, not callout boxes. The limit of one on a screen and the meaning of each type are our own choice, because when everything is marked, nothing stands out.  
**Source:** Alpizar, Adesope and Wong (2020), A Meta-Analysis of Signaling Principle in Multimedia Learning Environments (abstract read), <https://eric.ed.gov/?id=EJ1269127>; [`content/courses/README.md`](../../content/courses/README.md) (the four types)

### LW-15 Every screen is something to do
**Do:** Make every screen a quiz or a puzzle, with a sentence or two before what it asks. Start with a task so small that a newcomer cannot get lost, and add one thing at a time. If an explainer about the lesson's idea exists, it may come first, as a concept card, with only tasks after it. The tasks must still teach everything they need, for a learner who did not follow the explainer.  
**Fail it when:** A screen after the opening one only asks the learner to read, unless it is a concept card that comes first, or the one reading screen for which the chapter's plan says why a task cannot do the job. Fail it too when a quiz or puzzle has more than two sentences before its question or instruction, or when a task needs something that no lesson so far, this one's own cards included, has said. What only the explainer says does not count. If two sentences are too few to say it clearly (LW-08), move part of it to another task.  
**Why:** This is a product decision. In the older style about a third of the screens after the opening one only had something to read, and a fact that a question needed could sit in one sentence that was easy to miss. It fits what QP-01 says about practice, but no study we read tested lessons made only of tasks. The limit of two sentences is our own reading of "one or two short sentences".  
**Source:** The owner's later decisions ([README](./README.md)); [`lessonCards.ts`](../../frontend/src/components/step-player/lessonCards.ts)
