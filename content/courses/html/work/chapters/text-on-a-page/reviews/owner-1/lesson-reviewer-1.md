Verdict: pass
| # | Where | Rule | What is wrong | Change to make |
|---|---|---|---|---|

Assumed: round 1 (no round was given and no earlier review files were supplied; I did not look for any). Lessons 2 to 7 are treated as "written before the change" per `docs/learning-research/README.md`: not failed on LW-15 or on the LW-04 seen-first test. Lesson 1 gets both in full. Lesson 8 is a chapter quiz, so LW-01, LW-03 and LW-04 do not apply.

Checked hard, no row (the caller's four points):

1. Kept cards that need a removed or later card: none found.
   - Lesson 1: both "what does the page show" quizzes still rest on the tap for Alto's notices (now card 4). Its title says "Alto's two notices run together" and its explanation says "Each paragraph starts on a new line, with a gap between them". Card 2's explanation says "The page shows your words, and not the tags". Neither quiz relied on removed cards 3, 5 or 10.
   - Lessons 2 and 5: the one typed card now asks for both whole tags with no card that types only the name before it. LW-03 fails that only for "the first puzzle", and in each the first puzzle is a choice or a tap.
   - Lesson 8: the second-to-last quiz shows `strong` inside an `h2`. The only card that put `strong` inside a heading (lesson 6, old card 7) is gone. The question needs only "last opened, first closed", which lesson 6 still states for any two elements. No LW rule fails; whether it is fair is the question-reviewer's.
   - Lesson 8, card 1, "Some pieces have a slip in them": still true. The kitchen choice card and the `strong` typed card are both unclosed elements.

2. Tasks before the reading they need: none found.
   - Lesson 3, pick puzzle as second screen: it needs only "same name, with a slash". Lesson 1's closing-tag quiz, lesson 2's choice explanation and card 1's caption ("its slash is missing") say that. The word "element" first appears in the heading of the third screen; neither the pick's title nor its explanation uses it.
   - Lesson 3, Joe's typed card before the quiz: it comes after the element reading, and its hint uses nothing later. Alto's typed card still follows the reading about the missing `</p>`, which it needs.
   - Lesson 5: the tap follows the reading that introduces `strong`. The quiz that reads `strong` needs nothing from the cards between.
   - Lesson 7: the tap follows the `em` reading. The typed `em` card's hint ("strong would say that the word matters") follows the "Stressed or important?" reading. The heading-level card uses only lesson 4.

3. LW-03, puzzles on the new idea in order:
   - Lesson 1: tap a whole paragraph, tap four tags, type the letter, type both tags.
   - Lesson 2: choose both tags, type both tags.
   - Lesson 3: choose one closing tag, type one, type two.
   - Lesson 4: choose three levels, type two.
   - Lesson 5: tap, type both tags.
   - Lesson 6: tap two closing tags, type two.
   - Lesson 7: tap, type the name.
   - No lesson goes from typing back to tapping or choosing.

4. Reading that speaks of something just done:
   - Lessons 5 and 7: Shard's and Orb's reactions come straight after their fixes.
   - Lesson 3, "Orb counts again": it now comes three screens after the fix (element reading, Joe's typed card, the bike-class quiz). No "Fail it when" line is met. "Again" looks back to the intro's count, the text depends on no code from an earlier screen, and "Not every missing tag shows like that" reads well straight after the quiz that shows a missing tag. It does not break the lesson. The only legal repair would be to move the pick back after the element reading, which undoes the point of the move.

Tutor lines, not findings: in lesson 7, card 4, Alto says "Sometimes you'll want both" and Joe says "Now and then, you'll want both". The card that used both tags (old card 7) is gone, and lesson 8 has none. The lines do not contradict their card, but `reshape.md` does not list them among the lines it looked at.

Rulings: the four-card and five-card lessons and the quiz's five typed cards break no lesson for a learner.

Files reviewed (all under `/Users/williamtower/projects/learning_studio/content/courses/html/`): `lessons/01-two-notices-in-one-lump.json`, `lessons/02-what-is-this-page-called.json`, `lessons/03-the-heading-that-would-not-stop.json`, `lessons/04-which-part-belongs-where.json`, `lessons/05-the-line-nobody-noticed.json`, `lessons/06-tags-that-cross-over.json`, `lessons/07-say-it-out-loud.json`, `lessons/08-chapter-quiz-text-on-a-page.json`. For the order, `work/chapters/text-on-a-page/reshape.md` and `plan.md`. Voice files read in full: Alto's for lessons 1, 3, 5 and 7; the rest were searched, not read.

Rules checked: LW-01 (not lesson 8), LW-02, LW-03 (not lesson 8), LW-04 (first test on lessons 1 to 7; seen-first test on lesson 1 only, by the README's exemption; not lesson 8), LW-05 (no card walks through three or more steps), LW-06, LW-07, LW-08, LW-09, LW-10, LW-11, LW-12, LW-13, LW-14 (no callouts in these lessons), LW-15 (lesson 1 only, by the README's exemption for lessons 2 to 13). Wording rules LW-08, LW-10, LW-11, LW-12 and LW-13 were checked only where a removal or a move could have made a sentence wrong, as the caller set.
