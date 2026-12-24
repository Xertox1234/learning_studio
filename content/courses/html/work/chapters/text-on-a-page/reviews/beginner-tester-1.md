All nine folders are done, and every scored card has an answer. No card came out as "not taught". Five were "worked out": 06 card 7, 07 cards 7 and 14, quiz card 9, and pool cards 25 and 28 make six in total. The rest were taught.

Two things about how I worked:
- **One double read:** I opened folder 02 part 07 and folder 03 part 01 in the same step. Part 07 asked nothing, so no answer was seen early. Every other part was opened one at a time, after I had committed to an answer.
- **"Sure" on every card:** each "sure" rests on the quotation in its row. I know HTML in truth, so give more weight to the quotations than to the confidence.

## 01-two-notices-in-one-lump

```json
{"8": 1, "9": {"1": ["<p>"], "2": ["</p>"], "3": ["<p>"], "4": ["</p>"]}, "12": {"1": "p"}, "13": {"1": "<p>", "2": "</p>"}, "14": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 8 (quiz) | sure | taught | Part 01: "The browser starts each paragraph on a new line, with a gap between them" and "The tags do not show on the page". |
| 9 (tap_build_code) | sure | taught | Part 01: "`<p>` is the opening tag of a paragraph, and `</p>` is its closing tag", and the Card 7 example. |
| 12 (fill_blank_code) | sure | taught | Same words in part 01. The `<` and `</` are already there, so only the letter is needed. |
| 13 (fill_blank_code) | sure | taught | Same words in part 01, and the finished code in part 04. |
| 14 (quiz) | sure | taught | Part 03: "put each separate thought between its own `<p>` and `</p>`. Starting a new line in the code does not make a paragraph." |

## 02-what-is-this-page-called

```json
{"7": 2, "8": {"1": "<h1>", "2": "</h1>"}, "11": 0, "12": {"1": "h1"}, "13": {"1": "<h1>", "2": "</h1>"}, "14": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | Part 01: "The browser shows a main heading large and bold". |
| 8 (multiple_choice_code) | sure | taught | Part 01: "`<h1>` and `</h1>` mark the main heading of a page". |
| 11 (quiz) | sure | taught | Part 03: "use one `<h1>`, for the words that say what the whole page is about". |
| 12 (fill_blank_code) | sure | taught | Part 01, same words as card 8. |
| 13 (fill_blank_code) | sure | taught | Part 01, same words as card 8. |
| 14 (quiz) | sure | taught | Part 01, same words as card 8. No lesson had said that `<h>` is not a tag, but "1 means the top one" is enough to choose `<h1>`. |

## 03-the-heading-that-would-not-stop

```json
{"7": 1, "8": {"1": "</h1>"}, "11": {"1": "</h1>"}, "12": {"1": "</h1>", "2": "</p>"}, "13": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | Part 01: "The browser carries on with an element until it finds the closing tag" and "so the paragraphs after it become part of the heading". |
| 8 (multiple_choice_code) | sure | taught | Part 01: "The slash in `</h1>` ends the heading". |
| 11 (fill_blank_code) | sure | taught | Part 03: "The closing tag has the same name as the opening tag, with a slash before it". |
| 12 (fill_blank_code) | sure | taught | Part 03: "give each opening tag its closing tag, even where the page looks right without it". |
| 13 (quiz) | sure | taught | Part 01: "If you leave the slash out, you have written another opening tag". |

## 04-which-part-belongs-where

```json
{"7": 0, "8": {"1": "h2", "2": "h2", "3": "h3"}, "11": {"1": "h2", "2": "h3"}, "12": {"1": "<h2>", "2": "</h2>"}, "13": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | Part 01: "A heading belongs to the nearest heading above it that is one level up". |
| 8 (multiple_choice_code) | sure | taught | Part 01: "`<h2>` names a part of the page, and `<h3>` names a part of that part". The card title uses the same words. |
| 11 (fill_blank_code) | sure | taught | Part 01, same words. |
| 12 (fill_blank_code) | sure | taught | Part 01: "`<h2>` names a part of the page". |
| 13 (quiz) | sure | taught | Part 03: "Do not jump from `<h1>` to `<h3>`, or it looks as if a part is missing". The right option is almost the same sentence. |

## 05-the-line-nobody-noticed

```json
{"7": 2, "8": {"1": ["<strong>", "use the side door", "</strong>"]}, "11": {"1": "strong"}, "12": {"1": "<strong>", "2": "</strong>"}, "13": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | Part 01: "Browsers usually show the words in bold, and the rest of the sentence stays as it is". |
| 8 (tap_build_code) | sure | taught | Part 01: "They go inside the paragraph, right round those words", and the Card 6 example. |
| 11 (fill_blank_code) | sure | taught | Part 01: "`<strong>` and `</strong>` mark the words in a sentence that the reader must not miss". |
| 12 (fill_blank_code) | sure | taught | Part 01, same words. |
| 13 (quiz) | sure | taught | Part 03: "The more you mark, the less each one stands out". |

## 06-tags-that-cross-over

```json
{"7": 1, "8": {"1": ["</strong>", "</p>"]}, "11": {"1": "</strong>", "2": "</p>"}, "12": {"1": "<strong>", "2": "</strong>", "3": "</h1>"}, "13": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | Part 01: "`p` opens, then `strong` opens inside it. `strong` closes, then `p` closes." Folder 03 part 01: "The browser carries on with an element until it finds the closing tag". |
| 8 (tap_build_code) | sure | taught | Part 01: "Last opened, first closed" and "An inner element has to end before the outer one does". |
| 11 (fill_blank_code) | sure | taught | Part 03: "the element you opened last is the one you close first". |
| 12 (fill_blank_code) | sure | taught | Part 03, same words. This is the first `strong` inside a heading, but the card title says to do it. |
| 13 (quiz) | sure | taught | Part 03, same words, and its example `</p></strong>` "though the tags cross". |

## 07-say-it-out-loud

```json
{"7": 2, "8": {"1": ["<em>", "one", "</em>"]}, "11": {"1": "em"}, "12": {"1": "<em>", "2": "</em>", "3": "</strong>", "4": "</p>"}, "13": {"1": "h2"}, "14": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | Part 01: "The stress can change what the sentence means"; "he means one and not two"; and the explanation of the stressed "do". Nothing had yet said outright that the stressed word is the one being picked out from others. |
| 8 (tap_build_code) | sure | taught | Part 01: "`<em>` and `</em>` mark a stressed word", and the opening story about the word one. |
| 11 (fill_blank_code) | sure | taught | Part 01, same words. The card title says "Stress the word". |
| 12 (fill_blank_code) | sure | taught | Part 01, same words, and folder 06 part 03: "the element you opened last is the one you close first". This is the first time three elements are inside each other. |
| 13 (fill_blank_code) | sure | taught | Folder 04 part 01: "`<h2>` names a part of the page". |
| 14 (quiz) | sure | worked out | Part 02: "the sentence picks out one photograph from the others", and part 01: "The stress on do answers somebody who thought that there was no soup". The visitors have the time of day wrong, so it is "morning". |

## 08-chapter-quiz-text-on-a-page

```json
{"3": {"1": "h1"}, "4": {"1": "<p>", "2": "</p>"}, "5": 1, "6": {"1": "</h1>", "2": "</p>"}, "7": {"1": "h2", "2": "h3"}, "8": {"1": ["<strong>", "shut on Mondays", "</strong>"]}, "9": 0, "10": {"1": "<em>", "2": "</em>"}, "11": {"1": "</strong>", "2": "</p>"}, "12": 2, "13": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | Folder 02 part 03: "use one `<h1>`, for the words that say what the whole page is about". |
| 4 (fill_blank_code) | sure | taught | Folder 01 part 03: "put each separate thought between its own `<p>` and `</p>`". |
| 5 (quiz) | sure | taught | Folder 03 part 01: "`<h1>Workshop<h1>` starts a heading twice and ends it nowhere, so the paragraphs after it become part of the heading". |
| 6 (multiple_choice_code) | sure | taught | Folder 03 part 03: "The closing tag has the same name as the opening tag, with a slash before it". |
| 7 (fill_blank_code) | sure | taught | Folder 04 part 01: "`<h2>` names a part of the page, and `<h3>` names a part of that part". |
| 8 (tap_build_code) | sure | taught | Folder 05 part 01: "mark the words in a sentence that the reader must not miss". |
| 9 (quiz) | sure | worked out | Folder 07 part 02: "The `em` is round this, so the sentence picks out one photograph from the others". Also folder 07 part 07: "Leaning on Saturday would put right somebody who came on the wrong day", which nearly gives this answer away because it is the same sentence. |
| 10 (fill_blank_code) | sure | taught | Folder 07 part 01: "`<em>` and `</em>` mark a stressed word". |
| 11 (fill_blank_code) | sure | taught | Folder 06 part 03: "the element you opened last is the one you close first". |
| 12 (quiz) | sure | taught | Folder 06 part 03, same words, with the heading case in folder 06 part 05. |
| 13 (quiz) | sure | taught | Folder 01 part 02: "Each pair of tags makes its own paragraph, even when the code is on one line". |

## pool-text-on-a-page (the pool)

```json
{"1": 1, "2": {"1": ["<p>"], "2": ["</p>"], "3": ["<p>"], "4": ["</p>"]}, "3": {"1": "<p>", "2": "</p>"}, "4": 0, "5": 2, "6": {"1": "<h1>", "2": "</h1>"}, "7": {"1": "h1"}, "8": {"1": "<h1>", "2": "</h1>"}, "9": 0, "10": {"1": "</h1>"}, "11": {"1": "</h1>", "2": "</p>"}, "12": 1, "13": 2, "14": {"1": "h2", "2": "h3"}, "15": {"1": "h2", "2": "h2"}, "16": 0, "17": 1, "18": {"1": ["<strong>", "very deep", "</strong>"]}, "19": {"1": "strong"}, "20": 2, "21": 1, "22": {"1": ["</strong>", "</p>"]}, "23": {"1": "</strong>", "2": "</h2>"}, "24": 2, "25": 0, "26": {"1": ["<em>", "one", "</em>"]}, "27": {"1": "em"}, "28": 1}
```

Every quotation below comes from a lesson folder. I used none of what the app showed for other pool items.

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Folder 01 part 02: "Each pair of tags makes its own paragraph, even when the code is on one line". |
| 2 (tap_build_code) | sure | taught | Folder 01 part 01: "`<p>` is the opening tag of a paragraph, and `</p>` is its closing tag". |
| 3 (fill_blank_code) | sure | taught | Folder 01 part 03: "put each separate thought between its own `<p>` and `</p>`". |
| 4 (quiz) | sure | taught | Folder 01 part 01: "the browser shows a new line as a space". Small doubt: no lesson says what an empty line does, so nothing rules out option 2 directly. Option 0 is still the only one with a quotation. |
| 5 (quiz) | sure | taught | Folder 02 part 03: "the words that say what the whole page is about". |
| 6 (multiple_choice_code) | sure | taught | Folder 02 part 01: "`<h1>` and `</h1>` mark the main heading of a page". |
| 7 (fill_blank_code) | sure | taught | Folder 02 part 01, same words. |
| 8 (fill_blank_code) | sure | taught | Folder 02 part 01, same words. |
| 9 (quiz) | sure | taught | Folder 03 part 02: "Nothing closes the `h1`, so the browser carries on with the heading through the next line". |
| 10 (multiple_choice_code) | sure | taught | Folder 03 part 01: "The slash in `</h1>` ends the heading". |
| 11 (fill_blank_code) | sure | taught | Folder 03 part 03: "give each opening tag its closing tag". |
| 12 (quiz) | sure | taught | Folder 03 part 06: "Without the slash, the second tag opens another paragraph and the first is never closed". |
| 13 (quiz) | sure | taught | Folder 04 part 01: "A heading belongs to the nearest heading above it that is one level up". |
| 14 (multiple_choice_code) | sure | taught | Folder 04 part 01: "`<h2>` names a part of the page, and `<h3>` names a part of that part". |
| 15 (fill_blank_code) | sure | taught | Folder 04 part 03: "both parts of the page, so they have the same level, h2". |
| 16 (quiz) | sure | taught | Folder 04 part 03: "choose a level by where the part belongs and not by its size. Do not jump from `<h1>` to `<h3>`". |
| 17 (quiz) | sure | taught | Folder 05 part 02: "Only the words between `<strong>` and `</strong>` are marked". |
| 18 (tap_build_code) | sure | taught | Folder 05 part 01: "They go inside the paragraph, right round those words". |
| 19 (fill_blank_code) | sure | taught | Folder 05 part 01: "the words in a sentence that the reader must not miss". Small doubt: "at 10 tonight, not at midnight" is also a contrast, like the `em` sentences in folder 07. The title's "must not miss" settles it. |
| 20 (quiz) | sure | taught | Folder 05 part 03: "put `<strong>` round the few words that matter most to the reader". |
| 21 (quiz) | sure | taught | Folder 06 part 03: "the element you opened last is the one you close first". |
| 22 (tap_build_code) | sure | taught | Folder 06 part 03, same words. |
| 23 (fill_blank_code) | sure | taught | Folder 06 part 03, same words, and part 05: "the outer element is a heading, and the order is the same". |
| 24 (quiz) | sure | taught | Folder 06 part 01: "`strong` opens in the first paragraph, but its closing tag is in the second", and "the browser carries the bold on into the next paragraph". |
| 25 (quiz) | sure | worked out | Folder 07 part 02: "The `em` is round this, so the sentence picks out one photograph from the others". The step is to apply that to the small word "in". Option 2 also begins with "in the park", so a quick reader could take it. |
| 26 (tap_build_code) | sure | taught | Folder 07 part 03: `<em>one</em>` and "The stress on one says how many". Almost the same as the lesson's lamp line. |
| 27 (fill_blank_code) | sure | taught | Folder 07 part 01: "`<em>` and `</em>` mark a stressed word", with the example "We do have soup on Sundays". |
| 28 (quiz) | sure | worked out | Folder 07 part 07: "Leaning on morning says that it is not in the afternoon". People have the number wrong, so it is "three". |

I could tell what every question wanted, and I found no card where two answers looked equally right.
