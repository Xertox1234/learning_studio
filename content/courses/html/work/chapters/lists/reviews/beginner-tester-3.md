All 14 folders are done, in order. Every scored card has an answer, committed before I opened the next part.

**Process notes**
- **One slip:** I requested lesson 01 part-06 and lesson 02 part-01 in the same step, not one Read at a time. Part-06 has no question, and I had already answered card 14, so nothing was seen early.
- **No card came out as "not taught".** I found a quotation for each one. The few I marked "worked out" are where a step was needed.
- **Limits of this test:** I can check quotations, but I cannot fully switch off what I already know. Treat "sure" as "the words are there", not as proof that a beginner would find them easy.
- **Pool:** I used only lesson folders for pool items, not what the app showed for other pool items.

## 1. 01-two-notices-in-one-lump
```json
{"8": 1, "9": {"1": ["<p>"], "2": ["</p>"], "3": ["<p>"], "4": ["</p>"]}, "12": {"1": "p"}, "13": {"1": "<p>", "2": "</p>"}, "14": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 8 (quiz) | sure | taught | part-01: "The browser starts each paragraph on a new line, with a gap between them"; "The tags do not show on the page" |
| 9 (tap_build_code) | sure | taught | part-01: "`<p>` is the opening tag of a paragraph, and `</p>` is its closing tag" |
| 12 (fill_blank_code) | sure | taught | part-03: "put each separate thought between its own `<p>` and `</p>`". The brackets and slash are already in the code |
| 13 (fill_blank_code) | sure | taught | part-01, same words as card 9 |
| 14 (quiz) | sure | taught | part-03: "put each separate thought between its own..."; "Starting a new line in the code does not make a paragraph" |

## 2. 02-what-is-this-page-called
```json
{"7": 2, "8": {"1": "<h1>", "2": "</h1>"}, "11": 0, "12": {"1": "h1"}, "13": {"1": "<h1>", "2": "</h1>"}, "14": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part-01: "The browser shows a main heading large and bold" |
| 8 (multiple_choice_code) | sure | taught | part-01: "`<h1>` and `</h1>` mark the main heading of a page" |
| 11 (quiz) | sure | taught | part-03: "use one `<h1>`, for the words that say what the whole page is about" |
| 12 (fill_blank_code) | sure | taught | part-01, same words as card 8 |
| 13 (fill_blank_code) | sure | taught | part-01, same words as card 8 |
| 14 (quiz) | sure | taught | part-01: "The h is short for heading, and 1 means the top one" |

## 3. 03-the-heading-that-would-not-stop
```json
{"7": 1, "8": {"1": "</h1>"}, "11": {"1": "</h1>"}, "12": {"1": "</h1>", "2": "</p>"}, "13": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part-01: "The browser carries on with an element until it finds the closing tag"; "the paragraphs after it become part of the heading" |
| 8 (multiple_choice_code) | sure | taught | part-01: "The slash in `</h1>` ends the heading" |
| 11 (fill_blank_code) | sure | taught | part-03: "The closing tag has the same name as the opening tag, with a slash before it" |
| 12 (fill_blank_code) | sure | taught | part-03: "give each opening tag its closing tag" |
| 13 (quiz) | sure | taught | part-01: "If you leave the slash out, you have written another opening tag" |

## 4. 04-which-part-belongs-where
```json
{"7": 0, "8": {"1": "h2", "2": "h2", "3": "h3"}, "11": {"1": "h2", "2": "h3"}, "12": {"1": "<h2>", "2": "</h2>"}, "13": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part-01: "An `<h2>` belongs to the `<h1>`" |
| 8 (multiple_choice_code) | sure | taught | part-01: "`<h2>` names a part of the page, and `<h3>` names a part of that part" |
| 11 (fill_blank_code) | sure | taught | part-03: "go one level down for a part of the thing above" |
| 12 (fill_blank_code) | sure | taught | part-01: "`<h2>` names a part of the page" |
| 13 (quiz) | sure | taught | part-03: "Do not jump from `<h1>` to `<h3>`, or it looks as if a part is missing" |

## 5. 05-the-line-nobody-noticed
```json
{"7": 2, "8": {"1": ["<strong>", "side door", "</strong>"]}, "11": {"1": "strong"}, "12": {"1": "<strong>", "2": "</strong>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part-01: "Browsers usually show the words in bold, and the rest of the sentence stays as it is" |
| 8 (tap_build_code) | sure | taught | part-01: "They go inside the paragraph, right round those words" |
| 11 (fill_blank_code) | sure | taught | part-01: "`<strong>` and `</strong>` mark the words in a sentence that the reader must not miss" |
| 12 (fill_blank_code) | sure | taught | part-01, same words as card 11 |
| 13 (quiz) | sure | taught | part-03: "The more you mark, the less each one stands out" |

## 6. 06-tags-that-cross-over
```json
{"7": 1, "8": {"1": ["</strong>", "</p>"]}, "11": {"1": "</strong>", "2": "</p>"}, "12": {"1": "<strong>", "2": "</strong>", "3": "</h1>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part-01: "`p` opens, then `strong` opens inside it. `strong` closes, then `p` closes" |
| 8 (tap_build_code) | sure | taught | part-01: "An inner element has to end before the outer one does" |
| 11 (fill_blank_code) | sure | taught | part-03: "the element you opened last is the one you close first" |
| 12 (fill_blank_code) | sure | taught | part-03, same rule. First time the outer element is a heading, but the rule says "on any page, the element" |
| 13 (quiz) | sure | taught | part-03, same rule. Option 2 never closes `p` (lesson 03: "give each opening tag its closing tag") |

## 7. 07-say-it-out-loud
```json
{"7": 2, "8": {"1": ["<em>", "one", "</em>"]}, "11": {"1": "em"}, "12": {"1": "<em>", "2": "</em>", "3": "</strong>", "4": "</p>"}, "13": {"1": "h2"}, "14": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part-01: "it picks the word out from others: one lamp, and not two" |
| 8 (tap_build_code) | sure | taught | part-01: "`<em>` and `</em>` mark a stressed word" |
| 11 (fill_blank_code) | sure | taught | part-01, same words; the "We do have soup" example is the same kind of answer |
| 12 (fill_blank_code) | sure | taught | part-01 for `em`; 06 part-03 "the element you opened last is the one you close first". First time three elements are nested |
| 13 (fill_blank_code) | sure | taught | 04 part-01: "`<h2>` names a part of the page" |
| 14 (quiz) | sure | taught | part-01: "it picks the word out from others", so morning and not afternoon |

## 8. 08-chapter-quiz-text-on-a-page
```json
{"3": {"1": "h1"}, "4": {"1": "<p>", "2": "</p>"}, "5": 1, "6": {"1": "</h2>", "2": "</p>"}, "7": {"1": "h2", "2": "h3"}, "8": {"1": ["<strong>", "Mondays", "</strong>"]}, "9": 0, "10": {"1": "<em>", "2": "</em>"}, "11": {"1": "</strong>", "2": "</p>"}, "12": 2, "13": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | 02 part-03: "use one `<h1>`, for the words that say what the whole page is about" |
| 4 (fill_blank_code) | sure | taught | 01 part-01: "`<p>` is the opening tag of a paragraph, and `</p>` is its closing tag" |
| 5 (quiz) | sure | taught | 03 part-01: "The browser carries on with an element until it finds the closing tag". Shown there with `h1`; here it is `h2` |
| 6 (multiple_choice_code) | sure | taught | 03 part-03: "The closing tag has the same name as the opening tag, with a slash before it" |
| 7 (fill_blank_code) | sure | taught | 04 part-01: "`<h2>` names a part of the page, and `<h3>` names a part of that part" |
| 8 (tap_build_code) | sure | taught | 05 part-01: "mark the words in a sentence that the reader must not miss" |
| 9 (quiz) | sure | taught | 07 part-01: "it picks the word out from others" |
| 10 (fill_blank_code) | sure | taught | 07 part-01: "`<em>` and `</em>` mark a stressed word" |
| 11 (fill_blank_code) | sure | taught | 06 part-03: "the element you opened last is the one you close first" |
| 12 (quiz) | sure | taught | 06 part-03, same rule; 03 part-01 for the missing slash in option 1 |
| 13 (quiz) | sure | taught | 01 part-02: "Each pair of tags makes its own paragraph" |

## 9. 09-a-menu-in-one-long-sentence
```json
{"7": 1, "8": {"1": ["<ul>"], "2": ["<li>"], "3": ["</li>"], "4": ["<li>"], "5": ["</li>"], "6": ["<li>"], "7": ["</li>"], "8": ["</ul>"]}, "13": {"1": "ul", "2": "li"}, "14": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "15": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part-01: "`<li>` and `</li>` go round each item"; "puts each item on its own line, with a dot in front of it" |
| 8 (tap_build_code) | sure | taught | part-01: "`<ul>` and `</ul>` go round a whole list", and the three-item example |
| 13 (fill_blank_code) | sure | taught | part-01, same words as card 8 |
| 14 (fill_blank_code) | sure | taught | part-01, same words as card 8 |
| 15 (quiz) | sure | taught | part-03: "make a `ul` with an `li` for each" |

## 10. 10-first-this-then-that
```json
{"7": 2, "8": {"1": "<ol>", "2": "</ol>"}, "11": {"1": "ul", "2": "ol"}, "12": {"1": "<ol>", "2": "<li>", "3": "</li>", "4": "</ol>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part-01: "The browser puts a number in front of each item, starting at 1" |
| 8 (multiple_choice_code) | sure | taught | part-01: "`<ol>` and `</ol>` go round a list whose order matters" |
| 11 (fill_blank_code) | sure | taught | part-03: "If the list is now wrong, its order matters, so use `<ol>`. If it is just as good, use `<ul>`" |
| 12 (fill_blank_code) | sure | taught | part-01: `<ol>` as in card 8; "Its items are `li` elements, as in a `ul`" |
| 13 (quiz) | sure | worked out | part-03: "swap two of the items in your mind. If the list is now wrong, its order matters". I had to apply it to a list I could not see; 05 part-01 "People follow the directions in order" helps |

## 11. 11-the-line-that-is-not-an-item
```json
{"7": 1, "8": {"1": ["<li>", "Fill the bird bath", "</li>"]}, "11": 0, "12": {"1": "h2"}, "13": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "14": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part-01: "with no bullet or number. In an `ol`, it does not count it either". The options are themselves numbers: my answer is option 1, which reads "2" |
| 8 (tap_build_code) | sure | taught | part-01: "there may only be `li` elements" |
| 11 (quiz) | sure | taught | part-03: "A heading that names the whole list is not one of its items. Put it above the list" |
| 12 (fill_blank_code) | sure | taught | 04 part-01: "`<h2>` names a part of the page" |
| 13 (fill_blank_code) | sure | taught | 09 part-01: "`<ul>` and `</ul>` go round a whole list"; "The dot is called a bullet" |
| 14 (quiz) | sure | taught | part-01: "Directly inside a `ul` or an `ol`, there may only be `li` elements" |

## 12. 12-three-kinds-of-soup
```json
{"7": 0, "8": {"1": ["<ul>"], "2": ["</ul>", "</li>"]}, "11": 2, "12": {"1": "<ul>", "2": "</ul>", "3": "</li>"}, "13": {"1": "<li>", "2": "<ul>", "3": "</li>", "4": "</ul>"}, "14": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part-01: "It goes after the item's words and before the item's `</li>`"; "under the item that it belongs to" |
| 8 (tap_build_code) | sure | taught | part-01: "Its `</li>` comes after that list" |
| 11 (quiz) | sure | taught | part-03: "the smaller list is now directly inside the big one, and it belongs to no item" |
| 12 (fill_blank_code) | sure | taught | part-01, same words and the Tools example |
| 13 (fill_blank_code) | sure | worked out | The only nested example is a `ul` in a `ul`. "Bulleted" in the task gives `ul` (09 part-01), and 10 part-01 "Its items are `li` elements, as in a `ul`" covers the outer `ol` |
| 14 (quiz) | sure | taught | part-03: "give them a list of their own, before that item's `</li>`" |

## 13. 13-chapter-quiz-lists
```json
{"3": {"1": "h2", "2": "h3"}, "4": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "5": 0, "6": {"1": "<ol>", "2": "</ol>"}, "7": {"1": ["<li>", "Go in by the side door", "</li>"]}, "8": 1, "9": {"1": "</li>", "2": "</ul>"}, "10": 2, "11": {"1": ["<ul>"], "2": ["</ul>", "</li>"]}, "12": {"1": "</li>", "2": "</ul>", "3": "</li>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | 04 part-01: "`<h2>` names a part of the page, and `<h3>` names a part of that part" |
| 4 (fill_blank_code) | sure | taught | 09 part-03: "their order makes no difference, make a `ul` with an `li` for each" |
| 5 (quiz) | sure | taught | 10 part-01: "a list whose order matters" |
| 6 (fill_blank_code) | sure | taught | 10 part-01: "`<ol>` and `</ol>` go round a list whose order matters"; "puts a number in front of each item" |
| 7 (tap_build_code) | sure | taught | 11 part-01: "there may only be `li` elements" |
| 8 (quiz) | sure | taught | 11 part-01: "In an `ol`, it does not count it either". Options are numbers again: option 1 reads "3" |
| 9 (multiple_choice_code) | sure | taught | 09 part-03: "Close the list after its last item" |
| 10 (quiz) | sure | taught | 09 part-03: "Without `</ul>`... the next paragraph is set in from the left like the items" |
| 11 (tap_build_code) | sure | taught | 12 part-01: "after the item's words and before the item's `</li>`" |
| 12 (fill_blank_code) | sure | taught | 12 part-01: "Its `</li>` comes after that list"; 06 part-03 for last opened, first closed |
| 13 (quiz) | sure | taught | 12 part-03: "give them a list of their own, before that item's `</li>`" |

## 14. pool-lists (pool)
```json
{"1": 1, "2": {"1": ["<ul>"], "2": ["<li>", "Games", "</li>"], "3": ["</ul>"]}, "3": {"1": "ul", "2": "li"}, "4": 0, "5": 1, "6": {"1": "<ol>", "2": "</ol>"}, "7": {"1": "<ol>", "2": "</ol>"}, "8": 2, "9": 2, "10": {"1": ["<h2>Pool rules</h2>", "<ul>"]}, "11": {"1": "<li>", "2": "</li>"}, "12": 0, "13": 2, "14": {"1": ["<ul>"], "2": ["</ul>", "</li>"]}, "15": {"1": "<ul>", "2": "</ul>", "3": "</li>"}, "16": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | 09 part-01: "Words with no `li` round them get no bullet, and run on in one line". That one sentence carries the item |
| 2 (tap_build_code) | sure | taught | 09 part-01: "`<ul>` and `</ul>` go round a whole list"; "`<li>` and `</li>` go round each item" |
| 3 (fill_blank_code) | sure | taught | 09 part-01, same words as card 2 |
| 4 (quiz) | sure | taught | 09 part-03: "when a sentence names several things of one kind and their order makes no difference, make a `ul`"; 10 part-03 rules out the shower steps |
| 5 (quiz) | sure | taught | 10 part-01: "The browser puts a number in front of each item, starting at 1" |
| 6 (multiple_choice_code) | sure | taught | 10 part-01: "`<ol>` and `</ol>` go round a list whose order matters" |
| 7 (fill_blank_code) | sure | taught | 10 part-01, same words as cards 5 and 6 |
| 8 (quiz) | sure | taught | 10 part-01: "If you add a step in the middle, the browser numbers the steps after it again"; "You do not type the numbers" |
| 9 (quiz) | sure | taught | 11 part-01: "The browser still shows anything else you put there, but with no bullet or number". Shown there with a `p`; here it is an `h3` |
| 10 (tap_build_code) | sure | taught | 11 part-03: "Put it above the list, before `<ul>` or `<ol>`" |
| 11 (fill_blank_code) | sure | taught | 11 part-01: "there may only be `li` elements", and the example with `strong` inside an `li` |
| 12 (quiz) | sure | taught | 11 part-01: "Other elements can go inside an `li`", and the same example |
| 13 (quiz) | sure | taught | 12 part-01: "under the item that it belongs to". The code is long on one line, with two smaller lists to follow |
| 14 (tap_build_code) | sure | taught | 12 part-01 for the place and closing order; 10 part-03 for `ul` when any order is as good. 12 part-06 shows a `ul` inside an `ol` |
| 15 (fill_blank_code) | sure | taught | 12 part-01: "after the item's words and before the item's `</li>`" |
| 16 (quiz) | sure | taught | 12 part-01, same words as card 15 |

I had no trouble telling what any question wanted, and no card left me with two answers that both looked right.
