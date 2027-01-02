All eight folders were read part by part, in order, and every scored card (44 in all) was answered in writing before the next part was opened. Nothing other than the part files was opened. Every answer below is the one I committed to at the time; none was changed after a reveal.

Folders are under /private/tmp/claude-501/s/159152791903/scratchpad/beginner-ch1-r1/

Across the chapter, nothing came out as "not taught". The weakest spots are lesson 1 card 8, lesson 1 card 7 and lesson 6 card 7; the rows say why.

---

## 1. 01-two-notices-in-one-lump

```json
{"1": 0, "2": {"1": ["<p>", "Soup is hot.", "</p>"]}, "3": 2, "4": {"1": ["<p>"], "2": ["</p>"], "3": ["<p>"], "4": ["</p>"]}, "5": {"1": "p"}, "6": 1, "7": {"1": "<p>", "2": "</p>"}, "8": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Part 1, the question itself: "A tag is a short label in pointed brackets, and p is short for paragraph." |
| 2 (tap_build_code) | sure | taught | Part 2, the card's title: "the opening tag, your words, then the closing tag, which has a slash". Only one piece has a slash. |
| 3 (quiz) | half sure | taught | Part 3: "The closing tag has a slash before the letter", and the finished code of card 2, `<p>Soup is hot.</p>`. Doubt: in `<p/>` the slash is not before the letter, but only a careful look at the finished code tells a newcomer that `</p>` is the one. |
| 4 (tap_build_code) | sure | taught | Part 3's finished code `<p>Soup is hot.</p>` and the title "Give each one its own pair of tags". |
| 5 (fill_blank_code) | sure | taught | Part 1 "p is short for paragraph"; title "Type the letter that makes this a paragraph". |
| 6 (quiz) | half sure | taught | Part 5: "Each paragraph starts on a new line, with a gap between them", and part 3: "The page shows your words, and not the tags." Doubt: the code here is all on one line, which had not been shown before, so option 0 tempts a little. |
| 7 (fill_blank_code) | sure | taught | Parts 2 to 6, the finished codes with `<p>` and `</p>`. Doubt: the card says "the opening tag and the closing tag" and never says "paragraph"; I assumed a paragraph because no other tag has been taught. |
| 8 (quiz) | half sure | worked out | Part 4's title: "Alto's two notices run together. Give each one its own pair of tags", above two sentences on two lines of code; part 7: "Each paragraph starts on a new line, even when the code is all on one line." Nothing before this card says outright what a line break in the code does; that rule ("a new line in the code as a space") only comes in the answer afterwards. In the part files I could not see the page preview that "watch the page" refers to, so the step rests on the word "run together". Option 0 is a real pull for a newcomer. |

---

## 2. 02-what-is-this-page-called

```json
{"7": 2, "8": {"1": "<h1>", "2": "</h1>"}, "11": 0, "12": {"1": "<h1>", "2": "</h1>"}, "13": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | Part 1, card 5: "`<h1>` and `</h1>` mark the main heading" and "The browser shows a main heading large and bold". |
| 8 (multiple_choice_code) | sure | taught | Part 1, card 5 and card 6's code `<h1>Maple Yard Garden</h1>`. |
| 11 (quiz) | sure | taught | Part 3, card 10: "use one `<h1>`, for the words that say what the whole page is about". |
| 12 (fill_blank_code) | sure | taught | Part 3's finished code `<h1>Maple Yard Gallery</h1>`; title "make Maple Yard the main heading". |
| 13 (quiz) | sure | taught | Part 1, card 5: "`<h1>` and `</h1>` mark the main heading"; part 5's finished code. `<h>` has never been shown. |

---

## 3. 03-the-heading-that-would-not-stop

```json
{"4": {"1": "</h1>"}, "8": {"1": "</h1>"}, "9": 1, "12": {"1": "</h1>", "2": "</p>"}, "13": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 4 (multiple_choice_code) | sure | taught | Part 1, card 3: "The second `<h1>` should close the heading, but its slash is missing"; lesson 2's `</h1>`. |
| 8 (fill_blank_code) | sure | taught | Part 2: "The closing tag has the same name as the opening tag, with a slash before it"; card 7's code `<h1>Gallery</h1>`. |
| 9 (quiz) | sure | taught | Part 2, card 6: "The browser carries on with an element until it finds the closing tag ... so the paragraphs after it become part of the heading"; part 1's story: "Now every line is as big as the heading." |
| 12 (fill_blank_code) | sure | taught | Part 4, card 11: "give each opening tag its closing tag"; part 2: "same name as the opening tag, with a slash before it". |
| 13 (quiz) | sure | taught | Part 2, card 6: "If you leave the slash out, you have written another opening tag." |

---

## 4. 04-which-part-belongs-where

```json
{"7": 0, "8": {"1": "h2", "2": "h2", "3": "h3"}, "11": {"1": "h2", "2": "h3"}, "12": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | Part 1, card 5: "An `<h2>` belongs to the `<h1>`"; card 6's example, where Bike class is an h2 after an h3 and is still a part of the page. |
| 8 (multiple_choice_code) | sure | taught | Part 1, card 5: "`<h2>` names a part of the page, and `<h3>` names a part of that part"; the title says which is which. |
| 11 (fill_blank_code) | sure | taught | Same words as card 8, and part 3's finished code; the title says "a part of her page" and "a part of the show". |
| 12 (quiz) | sure | taught | Part 3, card 10: "Do not jump from `<h1>` to `<h3>`, or it looks as if a part is missing." |

---

## 5. 05-the-line-nobody-noticed

```json
{"7": {"1": ["<strong>", "side door", "</strong>"]}, "10": 2, "11": {"1": "<strong>", "2": "</strong>"}, "12": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (tap_build_code) | sure | taught | Part 1, card 5: "`<strong>` and `</strong>` mark the words ... They go inside the paragraph, right round those words"; card 6's code `<strong>at 5</strong>`. |
| 10 (quiz) | sure | taught | Part 1, card 5: "Browsers usually show the words in bold, and the rest of the sentence stays as it is." |
| 11 (fill_blank_code) | sure | taught | Part 2's finished code `<strong>side door</strong>`; title "mark the day that visitors must not miss" matches "the words ... that the reader must not miss". |
| 12 (quiz) | sure | taught | Part 2, card 9: "The more you mark, the less each one stands out." |

---

## 6. 06-tags-that-cross-over

```json
{"7": 1, "8": {"1": ["</strong>", "</p>"]}, "11": {"1": "</strong>", "2": "</p>"}, "12": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | half sure | worked out | Part 1, card 6: "`p` opens, then `strong` opens inside it. `strong` closes, then `p` closes"; lesson 3, part 2: "The browser carries on with an element until it finds the closing tag." No place says what "still open at a word" means; I had to read along the line and see that `</strong>` comes before "sharp" and `</p>` after it. |
| 8 (tap_build_code) | sure | taught | Part 1, card 5: "An inner element has to end before the outer one does"; the title says "the inner one before the outer one". |
| 11 (fill_blank_code) | sure | taught | Part 3, card 10: "the element you opened last is the one you close first"; part 3's finished code `</strong></p>`. |
| 12 (quiz) | sure | taught | Part 3, card 10, which shows the crossed line `</p></strong>` as the mistake, and the finished code of card 11. |

---

## 7. 07-say-it-out-loud

```json
{"7": {"1": ["<em>", "one", "</em>"]}, "10": {"1": "em"}, "11": 2, "12": {"1": "h2"}, "13": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (tap_build_code) | sure | taught | Part 1, card 5: "`<em>` and `</em>` mark a stressed word"; card 6's code `<em>do</em>`; the story says his voice "leans on the word one". |
| 10 (fill_blank_code) | sure | taught | Part 1, card 5 again; title "Stress the word that answers them". |
| 11 (quiz) | half sure | worked out | Part 1, card 5: stress "picks the word out from others: one lamp, and not two"; card 6: "The stress on do answers somebody who thought that there was no soup". I applied that to the word "this". |
| 12 (fill_blank_code) | sure | taught | Lesson 4, part 1, card 5: "`<h2>` names a part of the page"; title "both parts of the workshop page". |
| 13 (quiz) | sure | worked out | Part 2, card 9: "listen for the word that your voice leans on"; part 1: stress "picks the word out from others". People come in the afternoon, so the word to pick out is morning. |

---

## 8. 08-chapter-quiz-text-on-a-page

```json
{"3": {"1": "h1"}, "4": {"1": "<p>", "2": "</p>"}, "5": {"1": "</h2>", "2": "</p>"}, "6": {"1": "h2", "2": "h3"}, "7": {"1": ["<strong>", "Mondays", "</strong>"]}, "8": {"1": "<em>", "2": "</em>"}, "9": {"1": "</strong>", "2": "</p>"}, "10": 2, "11": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | Lesson 2, part 1: "`<h1>` and `</h1>` mark the main heading of a page"; lesson 4: "`<h1>` names the whole page". |
| 4 (fill_blank_code) | sure | taught | Lesson 1, part 7: "Type the opening tag and the closing tag", finished as `<p>Unplug your lamp first.</p>`. |
| 5 (multiple_choice_code) | sure | taught | Lesson 3, part 2: "The closing tag has the same name as the opening tag, with a slash before it." |
| 6 (fill_blank_code) | sure | taught | Lesson 4, part 1, card 5: "`<h2>` names a part of the page, and `<h3>` names a part of that part." |
| 7 (tap_build_code) | sure | taught | Lesson 5, part 1, card 5: "`<strong>` and `</strong>` mark the words in a sentence that the reader must not miss"; the title uses the same words, "must not miss". |
| 8 (fill_blank_code) | sure | taught | Lesson 7, part 1, card 5: "`<em>` and `</em>` mark a stressed word"; the title says "stress the word". |
| 9 (fill_blank_code) | sure | taught | Lesson 6, part 3, card 10: "the element you opened last is the one you close first"; lesson 6 card 11 was the same task. |
| 10 (quiz) | sure | worked out | Lesson 6, part 1, card 5: "An inner element has to end before the outer one does"; lesson 3: without the slash "you have written another opening tag". `strong` inside a heading had not been shown before, only inside a paragraph, so I carried the rule over. |
| 11 (quiz) | sure | taught | Lesson 1, part 9: "Only the tags make a new paragraph." There are two pairs of p tags. |
