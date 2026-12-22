I answered every scored card in all nine folders. Nothing came out as "not taught". Four cards are "worked out" instead of quoted directly: 06 card 7, 07 card 7, 07 card 14 and pool card 27.

Two things about how this was done:
- **Order:** once, I opened two parts in the same step: 01/part-06 and 02/part-01. 01/part-06 asks nothing, and every answer in folder 01 was already committed. After that I opened one part at a time.
- **Bias:** I found nothing I had to answer without a quotation. But the app marked every answer right, and I know this subject. Treat "sure" as "the quoted words are enough", not as proof that a beginner would find it easy.

L1 to L8 below mean folders 01 to 08.

## 01-two-notices-in-one-lump

```json
{"8": 1, "9": {"1": ["<p>"], "2": ["</p>"], "3": ["<p>"], "4": ["</p>"]}, "12": {"1": "p"}, "13": {"1": "<p>", "2": "</p>"}, "14": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 8 (quiz) | sure | taught | Part 1: "The browser starts each paragraph on a new line, with a gap between them"; "The tags do not show on the page" |
| 9 (tap_build_code) | sure | taught | Part 1: "`<p>` is the opening tag of a paragraph, and `</p>` is its closing tag", and the two-paragraph example |
| 12 (fill_blank_code) | sure | taught | Part 1, same words. The brackets and slash are already in the code, so only the letter is left |
| 13 (fill_blank_code) | sure | taught | Part 1 example, and the finished code shown in part 4 |
| 14 (quiz) | sure | taught | Part 3: "put each separate thought between its own `<p>` and `</p>`. Starting a new line in the code does not make a paragraph" |

## 02-what-is-this-page-called

```json
{"7": 2, "8": {"1": "<h1>", "2": "</h1>"}, "11": 0, "12": {"1": "h1"}, "13": {"1": "<h1>", "2": "</h1>"}, "14": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | Part 1: "The browser shows a main heading large and bold" |
| 8 (multiple_choice_code) | sure | taught | Part 1: "`<h1>` and `</h1>` mark the main heading of a page" |
| 11 (quiz) | sure | taught | Part 3: "use one `<h1>`, for the words that say what the whole page is about" |
| 12 (fill_blank_code) | sure | taught | Part 1, same words as card 8. The garden example is nearly the same |
| 13 (fill_blank_code) | sure | taught | Part 1 example, and the finished code in parts 3 and 5 |
| 14 (quiz) | sure | taught | Part 1: "The h is short for heading, and 1 means the top one". That no plain `h` tag exists is said only after the answer, but `<h1>` was the only form shown |

## 03-the-heading-that-would-not-stop

```json
{"7": 1, "8": {"1": "</h1>"}, "11": {"1": "</h1>"}, "12": {"1": "</h1>", "2": "</p>"}, "13": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | Part 1: "The browser carries on with an element until it finds the closing tag"; "the paragraphs after it become part of the heading" |
| 8 (multiple_choice_code) | sure | taught | Part 1: "The slash in `</h1>` ends the heading" |
| 11 (fill_blank_code) | sure | taught | Part 3: "The closing tag has the same name as the opening tag, with a slash before it" |
| 12 (fill_blank_code) | sure | taught | Part 3: "give each opening tag its closing tag", with the same-name rule |
| 13 (quiz) | sure | taught | Part 1: "If you leave the slash out, you have written another opening tag" |

## 04-which-part-belongs-where

```json
{"7": 0, "8": {"1": "h2", "2": "h2", "3": "h3"}, "11": {"1": "h2", "2": "h3"}, "12": {"1": "<h2>", "2": "</h2>"}, "13": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | Part 1: "An `<h2>` belongs to the `<h1>`" |
| 8 (multiple_choice_code) | sure | taught | Part 1: "`<h2>` names a part of the page, and `<h3>` names a part of that part". The title says which is a part of which |
| 11 (fill_blank_code) | sure | taught | Part 1, same words, and part 3: "go one level down for a part of the thing above" |
| 12 (fill_blank_code) | sure | taught | Part 1: "`<h2>` names a part of the page" |
| 13 (quiz) | sure | taught | Part 3: "Do not jump from `<h1>` to `<h3>`, or it looks as if a part is missing" |

## 05-the-line-nobody-noticed

```json
{"7": 2, "8": {"1": ["<strong>", "side door", "</strong>"]}, "11": {"1": "strong"}, "12": {"1": "<strong>", "2": "</strong>"}, "13": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | Part 1: "Only the time is between the `strong` tags"; "the rest of the sentence stays as it is" |
| 8 (tap_build_code) | sure | taught | Part 1: "They go inside the paragraph, right round those words" |
| 11 (fill_blank_code) | sure | taught | Part 1: "mark the words in a sentence that the reader must not miss" |
| 12 (fill_blank_code) | sure | taught | Part 1, same words. The title repeats "must not miss" |
| 13 (quiz) | sure | taught | Part 3: "The more you mark, the less each one stands out" |

## 06-tags-that-cross-over

```json
{"7": 1, "8": {"1": ["</strong>", "</p>"]}, "11": {"1": "</strong>", "2": "</p>"}, "12": {"1": "<strong>", "2": "</strong>", "3": "</h1>"}, "13": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | Part 1: "`p` opens, then `strong` opens inside it. `strong` closes, then `p` closes". L3 says an element runs until its closing tag. "Still open" is used in part 1 but not explained separately |
| 8 (tap_build_code) | sure | taught | Part 1: "An inner element has to end before the outer one does" |
| 11 (fill_blank_code) | sure | taught | Part 3: "the element you opened last is the one you close first" |
| 12 (fill_blank_code) | sure | taught | Same rule in part 3; `strong` from L5, `</h1>` from L2 and L3. This is the first `strong` inside a heading, but the title says to do it |
| 13 (quiz) | sure | taught | Part 3 shows `</p></strong>` as crossing |

## 07-say-it-out-loud

```json
{"7": 2, "8": {"1": ["<em>", "one", "</em>"]}, "11": {"1": "em"}, "12": {"1": "<em>", "2": "</em>", "3": "</strong>", "4": "</p>"}, "13": {"1": "h2"}, "14": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | Part 1: "it picks the word out from others: one lamp, and not two", applied to "this" |
| 8 (tap_build_code) | sure | taught | Part 1: "`<em>` and `</em>` mark a stressed word", and the story says his voice leans on "one" |
| 11 (fill_blank_code) | sure | taught | Part 1, same words, and the "We do have soup" example. The word "Stress" in the title points to `em`; without it I might have wondered about `strong` |
| 12 (fill_blank_code) | sure | taught | `em` from part 1; the closing order from L6: "the element you opened last is the one you close first". The code shows three elements, though L6 only showed two |
| 13 (fill_blank_code) | sure | taught | L4 part 1: "`<h2>` names a part of the page". It is not about this lesson's topic |
| 14 (quiz) | sure | worked out | Part 1: "it picks the word out from others". People come in the afternoon, so the word to pick out is morning |

## 08-chapter-quiz-text-on-a-page

```json
{"3": {"1": "h1"}, "4": {"1": "<p>", "2": "</p>"}, "5": 1, "6": {"1": "</h2>", "2": "</p>"}, "7": {"1": "h2", "2": "h3"}, "8": {"1": ["<strong>", "Mondays", "</strong>"]}, "9": 0, "10": {"1": "<em>", "2": "</em>"}, "11": {"1": "</strong>", "2": "</p>"}, "12": 2, "13": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | L2: `<h1>` is "for the words that say what the whole page is about" |
| 4 (fill_blank_code) | sure | taught | L1 part 1: the opening and closing tags of a paragraph |
| 5 (quiz) | sure | taught | L3 part 1: "`<h1>Workshop<h1>` starts a heading twice and ends it nowhere, so the paragraphs after it become part of the heading". Shown there with h1, here with h2; "The browser carries on with an element" covers both |
| 6 (multiple_choice_code) | sure | taught | L3 part 3: "The closing tag has the same name as the opening tag, with a slash before it" |
| 7 (fill_blank_code) | sure | taught | L4 part 1: the meanings of h2 and h3 |
| 8 (tap_build_code) | sure | taught | L5 part 1: "the words in a sentence that the reader must not miss" |
| 9 (quiz) | sure | taught | L7 part 1: "it picks the word out from others", and the answer shown for L7 card 7 is the same kind of question |
| 10 (fill_blank_code) | sure | taught | L7 part 1: "`<em>` and `</em>` mark a stressed word", and the "do have soup" example answers people in the same way |
| 11 (fill_blank_code) | sure | taught | L6 part 3: "the element you opened last is the one you close first" |
| 12 (quiz) | sure | taught | L6 part 3 for the order; L3 for the missing slash |
| 13 (quiz) | sure | taught | L1 part 2: "Each pair of tags makes its own paragraph" |

## pool-text-on-a-page (the pool)

Only the lesson folders and each item's own words were counted here.

```json
{"1": 1, "2": {"1": ["<p>"], "2": ["</p>"], "3": ["<p>"], "4": ["</p>"]}, "3": {"1": "<p>", "2": "</p>"}, "4": 0, "5": 2, "6": {"1": "<h1>", "2": "</h1>"}, "7": {"1": "h1"}, "8": {"1": "<h1>", "2": "</h1>"}, "9": 0, "10": {"1": "</h1>"}, "11": {"1": "</h1>", "2": "</p>"}, "12": 1, "13": 2, "14": {"1": "h2", "2": "h3"}, "15": {"1": "h2", "2": "h2"}, "16": 0, "17": 1, "18": {"1": ["<strong>", "very deep", "</strong>"]}, "19": {"1": "strong"}, "20": 2, "21": 1, "22": {"1": ["</strong>", "</p>"]}, "23": {"1": "</strong>", "2": "</h2>"}, "24": 2, "25": {"1": ["<em>", "back", "</em>"]}, "26": {"1": "em"}, "27": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | L1 part 2: "Each pair of tags makes its own paragraph, even when the code is on one line" |
| 2 (tap_build_code) | sure | taught | L1 part 1: the opening and closing tags, and the example |
| 3 (fill_blank_code) | sure | taught | L1 part 3: "put each separate thought between its own `<p>` and `</p>`" |
| 4 (quiz) | sure | taught | L1 part 1: "the browser shows a new line as a space. ... An empty line in the code would not help" |
| 5 (quiz) | sure | taught | L2 part 3: "the words that say what the whole page is about" |
| 6 (multiple_choice_code) | sure | taught | L2 part 1: "`<h1>` and `</h1>` mark the main heading of a page" |
| 7 (fill_blank_code) | sure | taught | L2 part 1, same words. "Tag name" is not explained as a term, but L3 speaks of "the same name", and the brackets are already there |
| 8 (fill_blank_code) | sure | taught | L2 part 1, same words |
| 9 (quiz) | sure | taught | L3 part 1: "The browser carries on with an element until it finds the closing tag" |
| 10 (multiple_choice_code) | sure | taught | L3 part 1: "The slash in `</h1>` ends the heading" |
| 11 (fill_blank_code) | sure | taught | L3 part 3: "give each opening tag its closing tag". The title does not say where the tags go, but each gap is at the end of a line |
| 12 (quiz) | sure | taught | L3 part 1: "If you leave the slash out, you have written another opening tag" |
| 13 (quiz) | sure | taught | L4 part 1: "To see where an `<h3>` belongs, look up the page to the nearest `<h2>`" |
| 14 (multiple_choice_code) | sure | taught | L4 part 1: the meanings of h2 and h3 |
| 15 (fill_blank_code) | sure | taught | L4 part 3: "both parts of the page, so they have the same level, h2" |
| 16 (quiz) | sure | taught | L4 part 3: "choose a level by where the part belongs and not by its size. Do not jump from `<h1>` to `<h3>`" |
| 17 (quiz) | sure | taught | L5 part 2: "Only the words between `<strong>` and `</strong>` are marked" |
| 18 (tap_build_code) | sure | taught | L5 part 1: "right round those words". The title says "keep people safe" and not "must not miss", but the pieces allow only `strong` |
| 19 (fill_blank_code) | sure | taught | L5 part 1: "the reader must not miss" |
| 20 (quiz) | sure | taught | L5 part 3: "put `<strong>` round the few words that matter most"; "The more you mark, the less each one stands out" |
| 21 (quiz) | sure | taught | L6 part 3: the crossing example and "last opened, first closed" |
| 22 (tap_build_code) | sure | taught | L6 part 1: "An inner element has to end before the outer one does" |
| 23 (fill_blank_code) | sure | taught | L6 part 5 did the same with an h1: "strong was opened last, so it is closed first, and then the h1" |
| 24 (quiz) | sure | taught | L6 part 1: "`strong` opens in the first paragraph, but its closing tag is in the second"; "the browser carries the bold on into the next paragraph" |
| 25 (tap_build_code) | sure | taught | L7 part 1: "mark a stressed word"; "picks the word out from others". `back` is the only word among the pieces |
| 26 (fill_blank_code) | sure | taught | L7 part 1: the "We do have soup on Sundays" example is nearly the same sentence |
| 27 (quiz) | sure | worked out | L7 part 1: "it picks the word out from others: one lamp, and not two". People keep books for four weeks, so the word is three |
