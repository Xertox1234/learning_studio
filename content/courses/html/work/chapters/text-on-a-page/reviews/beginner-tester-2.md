All nine folders are done, 79 parts, with an answer committed before each next part was opened. No scored card came out as "not taught".

**One slip in the method:** I opened lesson 2 part 7 and lesson 3 part 1 in the same step. Lesson 2's last question was already answered, and part 7 asks nothing, so no answer was affected.

"L1 p1" means lesson folder 1, part-01.

## 01-two-notices-in-one-lump

```json
{"8": 1, "9": {"1": ["<p>"], "2": ["</p>"], "3": ["<p>"], "4": ["</p>"]}, "12": {"1": "p"}, "13": {"1": "<p>", "2": "</p>"}, "14": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 8 (quiz) | sure | taught | L1 p1: "The browser starts each paragraph on a new line, with a gap between them"; "The tags do not show on the page" |
| 9 (tap_build_code) | sure | taught | L1 p1: "`<p>` is the opening tag of a paragraph, and `</p>` is its closing tag", and the bread example |
| 12 (fill_blank_code) | sure | taught | L1 p1, same words. The `<`, `>` and `/` are already there, so only the letter is missing |
| 13 (fill_blank_code) | sure | taught | L1 p1 and p3: "put each separate thought between its own `<p>` and `</p>`" |
| 14 (quiz) | sure | taught | L1 p3: "With one pair round both notices, they would still be one paragraph"; "Starting a new line in the code does not make a paragraph" |

## 02-what-is-this-page-called

```json
{"7": 2, "8": {"1": "<h1>", "2": "</h1>"}, "11": 0, "12": {"1": "h1"}, "13": {"1": "<h1>", "2": "</h1>"}, "14": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | L2 p1: "The browser shows a main heading large and bold" |
| 8 (multiple_choice_code) | sure | taught | L2 p1: "`<h1>` and `</h1>` mark the main heading of a page" |
| 11 (quiz) | sure | taught | L2 p3: "use one `<h1>`, for the words that say what the whole page is about" |
| 12 (fill_blank_code) | sure | taught | L2 p1 and p3, same words |
| 13 (fill_blank_code) | sure | taught | L2 p1, and the finished code in p3 |
| 14 (quiz) | sure | taught | L2 p1: "The h is short for heading, and 1 means the top one" |

## 03-the-heading-that-would-not-stop

```json
{"7": 1, "8": {"1": "</h1>"}, "11": {"1": "</h1>"}, "12": {"1": "</h1>", "2": "</p>"}, "13": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | L3 p1: "The browser carries on with an element until it finds the closing tag"; "the paragraphs after it become part of the heading" |
| 8 (multiple_choice_code) | sure | taught | L3 p1: "The slash in `</h1>` ends the heading" |
| 11 (fill_blank_code) | sure | taught | L3 p1 as above; p3: "The closing tag has the same name as the opening tag, with a slash before it" |
| 12 (fill_blank_code) | sure | taught | L3 p3: same words, and "give each opening tag its closing tag" |
| 13 (quiz) | sure | taught | L3 p1: "If you leave the slash out, you have written another opening tag" |

## 04-which-part-belongs-where

```json
{"7": 0, "8": {"1": "h2", "2": "h2", "3": "h3"}, "11": {"1": "h2", "2": "h3"}, "12": {"1": "<h2>", "2": "</h2>"}, "13": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | L4 p1: "An `<h2>` belongs to the `<h1>`" |
| 8 (multiple_choice_code) | sure | taught | L4 p1: "`<h2>` names a part of the page, and `<h3>` names a part of that part" |
| 11 (fill_blank_code) | sure | taught | L4 p1, same words; the task says which is a part of which |
| 12 (fill_blank_code) | sure | taught | L4 p1: "`<h2>` names a part of the page" |
| 13 (quiz) | sure | taught | L4 p3: "Do not jump from `<h1>` to `<h3>`, or it looks as if a part is missing" |

## 05-the-line-nobody-noticed

```json
{"7": 2, "8": {"1": ["<strong>", "use the side door", "</strong>"]}, "11": {"1": "strong"}, "12": {"1": "<strong>", "2": "</strong>"}, "13": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | L5 p1: "Browsers usually show the words in bold, and the rest of the sentence stays as it is" |
| 8 (tap_build_code) | sure | taught | L5 p1: "They go inside the paragraph, right round those words" |
| 11 (fill_blank_code) | sure | taught | L5 p1: "mark the words in a sentence that the reader must not miss" |
| 12 (fill_blank_code) | sure | taught | L5 p1, same words; the task repeats "must not miss" |
| 13 (quiz) | sure | taught | L5 p3: "The more you mark, the less each one stands out" |

## 06-tags-that-cross-over

```json
{"7": 1, "8": {"1": ["</strong>", "</p>"]}, "11": {"1": "</strong>", "2": "</p>"}, "12": {"1": "<strong>", "2": "</strong>", "3": "</h1>"}, "13": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | L6 p1: "`strong` closes, then `p` closes" |
| 8 (tap_build_code) | sure | taught | L6 p1: "An inner element has to end before the outer one does"; the task also says the order |
| 11 (fill_blank_code) | sure | taught | L6 p3: "the element you opened last is the one you close first" |
| 12 (fill_blank_code) | sure | worked out | L6 p3, same rule, with `</h1>` from L3. Until now `strong` had only been shown inside a paragraph, but the task says to put it in the heading |
| 13 (quiz) | sure | taught | L6 p3, same rule, and "looks right on the page, though the tags cross" |

## 07-say-it-out-loud

```json
{"7": 2, "8": {"1": ["<em>", "one", "</em>"]}, "11": {"1": "em"}, "12": {"1": "<em>", "2": "</em>", "3": "</strong>", "4": "</p>"}, "13": {"1": "h2"}, "14": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | L7 p1: "it picks the word out from others: one lamp, and not two" |
| 8 (tap_build_code) | sure | taught | L7 p1: "`<em>` and `</em>` mark a stressed word" |
| 11 (fill_blank_code) | sure | taught | L7 p1: "The stress on do answers somebody who thought that there was no soup"; the task says "Stress the word" |
| 12 (fill_blank_code) | sure | worked out | `em` from L7 p1 and the closing order from L6 p3. Three elements inside each other is new, but the rule stretches to it |
| 13 (fill_blank_code) | sure | taught | L4 p1: "The lamp class and the bike class are two parts of the workshop page", with the same headings as `<h2>` in the example |
| 14 (quiz) | sure | worked out | L7 p1: "one lamp, and not two", so morning and not afternoon |

## 08-chapter-quiz-text-on-a-page

```json
{"3": {"1": "h1"}, "4": {"1": "<p>", "2": "</p>"}, "5": 1, "6": {"1": "</h2>", "2": "</p>"}, "7": {"1": "h2", "2": "h3"}, "8": {"1": ["<strong>", "shut on Mondays", "</strong>"]}, "9": 0, "10": {"1": "<em>", "2": "</em>"}, "11": {"1": "</strong>", "2": "</p>"}, "12": 2, "13": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | L2 p3: "the words that say what the whole page is about" |
| 4 (fill_blank_code) | sure | taught | L1 p1: "`<p>` is the opening tag of a paragraph" |
| 5 (quiz) | sure | worked out | L3 p1 showed this with `h1`: "starts a heading twice and ends it nowhere". L4 says `h2` is a heading too, so I took it to act the same |
| 6 (multiple_choice_code) | sure | taught | L3 p3: "The closing tag has the same name as the opening tag, with a slash before it" |
| 7 (fill_blank_code) | sure | taught | L4 p1: "`<h2>` names a part of the page, and `<h3>` names a part of that part" |
| 8 (tap_build_code) | sure | taught | L5 p1: "the words in a sentence that the reader must not miss" |
| 9 (quiz) | sure | taught | L7 p1: "it picks the word out from others" |
| 10 (fill_blank_code) | sure | taught | L7 p1: "`<em>` and `</em>` mark a stressed word" |
| 11 (fill_blank_code) | sure | taught | L6 p3: "the element you opened last is the one you close first" |
| 12 (quiz) | sure | taught | L6 p3, same rule; L6 p5 showed it in a heading |
| 13 (quiz) | sure | taught | L1 p2: "Each pair of tags makes its own paragraph" |

## pool-text-on-a-page (the pool)

Each item was judged only against the lesson folders.

```json
{"1": 1, "2": {"1": ["<p>"], "2": ["</p>"], "3": ["<p>"], "4": ["</p>"]}, "3": {"1": "<p>", "2": "</p>"}, "4": 0, "5": 2, "6": {"1": "<h1>", "2": "</h1>"}, "7": {"1": "h1"}, "8": {"1": "<h1>", "2": "</h1>"}, "9": 0, "10": {"1": "</h1>"}, "11": {"1": "</h1>", "2": "</p>"}, "12": 1, "13": 2, "14": {"1": "h2", "2": "h3"}, "15": {"1": "h2", "2": "h2"}, "16": 0, "17": 1, "18": {"1": ["<strong>", "very deep", "</strong>"]}, "19": {"1": "strong"}, "20": 2, "21": 1, "22": {"1": ["</strong>", "</p>"]}, "23": {"1": "</strong>", "2": "</h2>"}, "24": 2, "25": 0, "26": {"1": ["<em>", "back", "</em>"]}, "27": {"1": "em"}, "28": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | L1 p2: "Each pair of tags makes its own paragraph, even when the code is on one line" |
| 2 (tap_build_code) | sure | taught | L1 p1: opening and closing tag of a paragraph |
| 3 (fill_blank_code) | sure | taught | L1 p3: "put each separate thought between its own `<p>` and `</p>`" |
| 4 (quiz) | sure | taught | L1 p1: "the browser shows a new line as a space"; "An empty line in the code would not help" |
| 5 (quiz) | sure | taught | L2 p3: "the words that say what the whole page is about" |
| 6 (multiple_choice_code) | sure | taught | L2 p1: "`<h1>` and `</h1>` mark the main heading of a page" |
| 7 (fill_blank_code) | sure | taught | L2 p1, same words |
| 8 (fill_blank_code) | sure | taught | L2 p1, same words |
| 9 (quiz) | sure | taught | L3 p2: "Nothing closes the `h1`, so the browser carries on with the heading through the next line" |
| 10 (multiple_choice_code) | sure | taught | L3 p1: "The slash in `</h1>` ends the heading" |
| 11 (fill_blank_code) | sure | taught | L3 p3: "give each opening tag its closing tag"; same name with a slash |
| 12 (quiz) | sure | taught | L3 p1: "If you leave the slash out, you have written another opening tag" |
| 13 (quiz) | sure | taught | L4 p1: "To see where an `<h3>` belongs, look up the page to the nearest `<h2>`" |
| 14 (multiple_choice_code) | sure | taught | L4 p1: `<h2>` a part of the page, `<h3>` "a part of that part" |
| 15 (fill_blank_code) | sure | taught | L4 p3: "both parts of the page, so they have the same level, h2" |
| 16 (quiz) | sure | taught | L4 p3: "choose a level by where the part belongs and not by its size. Do not jump from `<h1>` to `<h3>`" |
| 17 (quiz) | sure | taught | L5 p2: "Only the words between `<strong>` and `</strong>` are marked" |
| 18 (tap_build_code) | sure | taught | L5 p1: "right round those words". The task says "keep people safe", not "must not miss", but only `strong` had both its tags among the pieces |
| 19 (fill_blank_code) | sure | taught | L5 p1: "the words in a sentence that the reader must not miss" |
| 20 (quiz) | sure | taught | L5 p3: "put `<strong>` round the few words that matter most" |
| 21 (quiz) | sure | taught | L6 p3: "the element you opened last is the one you close first" |
| 22 (tap_build_code) | sure | taught | L6 p3, same rule |
| 23 (fill_blank_code) | sure | taught | L6 p5: "Here the outer element is a heading, and the order is the same". Shown with `h1`, here it is `h2` |
| 24 (quiz) | sure | taught | L6 p1: "`strong` opens in the first paragraph, but its closing tag is in the second"; "the browser carries the bold on into the next paragraph" |
| 25 (quiz) | half sure | worked out | L7 p1: "it picks the word out from others", and L7 p2: the `em` is round one word only. So "in" is set against "beside". Option 2, "in the park and not in the hall", also pulled at me, because it is what I would more often want to say; I ruled it out because park is not the word in `em` |
| 26 (tap_build_code) | sure | taught | L7 p1: "`<em>` and `</em>` mark a stressed word" |
| 27 (fill_blank_code) | sure | taught | L7 p1: the example with the stressed "do", which answers somebody who thought the opposite |
| 28 (quiz) | sure | worked out | L7 p1: "one lamp, and not two", so three and not four |
