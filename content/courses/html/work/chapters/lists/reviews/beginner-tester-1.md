All 14 folders were read in order, and every scored card was answered before I opened the part that shows its answer. No answer was changed afterwards.

- **Reading slip:** I once opened two parts in one step: 01 part-06 and 02 part-01. 01 part-06 only showed the answer to card 14, which I had already given, and asked nothing. Every other part was opened singly.
- **Not taught:** no card came out as not taught.
- **Unquotable knowledge:** I did not knowingly use anything I could not quote.
- **Pool:** the pool answers use only the lesson folders and the item itself.

## 1. 01-two-notices-in-one-lump
```json
{"8": 1, "9": {"1": ["<p>"], "2": ["</p>"], "3": ["<p>"], "4": ["</p>"]}, "12": {"1": "p"}, "13": {"1": "<p>", "2": "</p>"}, "14": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 8 (quiz) | sure | taught | part 1: "The browser starts each paragraph on a new line"; "The tags do not show on the page" |
| 9 (tap_build_code) | sure | taught | part 1: "`<p>` is the opening tag of a paragraph, and `</p>` is its closing tag" |
| 12 (fill_blank_code) | sure | taught | part 3: "put each separate thought between its own `<p>` and `</p>`". The `<`, `>` and `/` are already typed, so only the letter is left. |
| 13 (fill_blank_code) | sure | taught | part 1, the opening and closing tag sentence; part 4 shows a finished one |
| 14 (quiz) | sure | taught | part 3: "With one pair round both notices, they would still be one paragraph"; "Starting a new line in the code does not make a paragraph" |

## 2. 02-what-is-this-page-called
```json
{"7": 2, "8": {"1": "<h1>", "2": "</h1>"}, "11": 0, "12": {"1": "h1"}, "13": {"1": "<h1>", "2": "</h1>"}, "14": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part 1: "The browser shows a main heading large and bold" |
| 8 (multiple_choice_code) | sure | taught | part 1: "`<h1>` and `</h1>` mark the main heading of a page" |
| 11 (quiz) | sure | taught | part 3: "use one `<h1>`, for the words that say what the whole page is about" |
| 12 (fill_blank_code) | sure | taught | parts 1 and 3, same sentences |
| 13 (fill_blank_code) | sure | taught | part 1: "`<h1>` and `</h1>` mark the main heading" |
| 14 (quiz) | sure | taught | part 1: "The h is short for heading, and 1 means the top one". That `<h>` does not exist is only said in the answer, but the right option is quoted directly. |

## 3. 03-the-heading-that-would-not-stop
```json
{"7": 1, "8": {"1": "</h1>"}, "11": {"1": "</h1>"}, "12": {"1": "</h1>", "2": "</p>"}, "13": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part 1: "The browser carries on with an element until it finds the closing tag"; "the paragraphs after it become part of the heading" |
| 8 (multiple_choice_code) | sure | taught | part 1: "The slash in `</h1>` ends the heading" |
| 11 (fill_blank_code) | sure | taught | part 3: "The closing tag has the same name as the opening tag, with a slash before it" |
| 12 (fill_blank_code) | sure | taught | part 3, same sentence, and "give each opening tag its closing tag" |
| 13 (quiz) | sure | taught | part 1: "If you leave the slash out, you have written another opening tag" |

## 4. 04-which-part-belongs-where
```json
{"7": 0, "8": {"1": "h2", "2": "h2", "3": "h3"}, "11": {"1": "h2", "2": "h3"}, "12": {"1": "<h2>", "2": "</h2>"}, "13": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part 1: "An `<h2>` belongs to the `<h1>`" |
| 8 (multiple_choice_code) | sure | taught | part 1: "`<h2>` names a part of the page, and `<h3>` names a part of that part" |
| 11 (fill_blank_code) | sure | taught | same sentence; part 3: "go one level down for a part of the thing above" |
| 12 (fill_blank_code) | sure | taught | part 1: "`<h2>` names a part of the page" |
| 13 (quiz) | sure | taught | part 3: "Do not jump from `<h1>` to `<h3>`, or it looks as if a part is missing" |

## 5. 05-the-line-nobody-noticed
```json
{"7": 2, "8": {"1": ["<strong>", "side door", "</strong>"]}, "11": {"1": "strong"}, "12": {"1": "<strong>", "2": "</strong>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part 1: "Browsers usually show the words in bold, and the rest of the sentence stays as it is" |
| 8 (tap_build_code) | sure | taught | part 1: "They go inside the paragraph, right round those words" |
| 11 (fill_blank_code) | sure | taught | part 1: "`<strong>` and `</strong>` mark the words in a sentence that the reader must not miss" |
| 12 (fill_blank_code) | sure | taught | same sentence; the question repeats "must not miss" |
| 13 (quiz) | sure | taught | part 3: "The more you mark, the less each one stands out" |

## 6. 06-tags-that-cross-over
```json
{"7": 1, "8": {"1": ["</strong>", "</p>"]}, "11": {"1": "</strong>", "2": "</p>"}, "12": {"1": "<strong>", "2": "</strong>", "3": "</h1>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | part 1: "`p` opens, then `strong` opens inside it. `strong` closes, then `p` closes". "Still open" has to be read off the code. |
| 8 (tap_build_code) | sure | taught | part 1: "An inner element has to end before the outer one does"; the question also says "the inner one before the outer one" |
| 11 (fill_blank_code) | sure | taught | part 3: "the element you opened last is the one you close first" |
| 12 (fill_blank_code) | sure | worked out | same rule, but `strong` had only been shown inside a paragraph (lesson 05: "They go inside the paragraph"). The question says to do it in a heading, so the step is small. |
| 13 (quiz) | sure | taught | part 3: "`p` closes before the `strong` inside it", and the last-opened rule |

## 7. 07-say-it-out-loud
```json
{"7": 2, "8": {"1": ["<em>", "one", "</em>"]}, "11": {"1": "em"}, "12": {"1": "<em>", "2": "</em>", "3": "</strong>", "4": "</p>"}, "13": {"1": "h2"}, "14": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | part 1: "it picks the word out from others: one lamp, and not two" |
| 8 (tap_build_code) | sure | taught | part 1: "`<em>` and `</em>` mark a stressed word" |
| 11 (fill_blank_code) | sure | taught | same sentence; the question says "Stress the word" |
| 12 (fill_blank_code) | sure | worked out | three elements deep is new; it follows from `em` (part 1) and lesson 06 part 3: "the element you opened last is the one you close first" |
| 13 (fill_blank_code) | sure | taught | lesson 04 part 1: "`<h2>` names a part of the page" |
| 14 (quiz) | sure | worked out | part 1, "picks the word out from others", with "in the afternoon" in the question |

## 8. 08-chapter-quiz-text-on-a-page
```json
{"3": {"1": "h1"}, "4": {"1": "<p>", "2": "</p>"}, "5": 1, "6": {"1": "</h2>", "2": "</p>"}, "7": {"1": "h2", "2": "h3"}, "8": {"1": ["<strong>", "Mondays", "</strong>"]}, "9": 0, "10": {"1": "<em>", "2": "</em>"}, "11": {"1": "</strong>", "2": "</p>"}, "12": 2, "13": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | lesson 02 part 3: "for the words that say what the whole page is about" |
| 4 (fill_blank_code) | sure | taught | lesson 01 part 1, the `<p>` and `</p>` sentence |
| 5 (quiz) | sure | taught | lesson 03 part 1: "`<h1>Workshop<h1>` starts a heading twice and ends it nowhere, so the paragraphs after it become part of the heading". Shown with h1, asked with h2. |
| 6 (multiple_choice_code) | sure | taught | lesson 03 part 3: "The closing tag has the same name as the opening tag, with a slash before it" |
| 7 (fill_blank_code) | sure | taught | lesson 04 part 1, the levels sentence |
| 8 (tap_build_code) | sure | taught | lesson 05 part 1: "the words in a sentence that the reader must not miss" |
| 9 (quiz) | sure | worked out | lesson 07 part 1: "it picks the word out from others" |
| 10 (fill_blank_code) | sure | taught | lesson 07 part 1: "`<em>` and `</em>` mark a stressed word" |
| 11 (fill_blank_code) | sure | taught | lesson 06 part 3, last opened, first closed |
| 12 (quiz) | sure | taught | lesson 06 part 3, same rule; part 4 showed `</strong></h1>` |
| 13 (quiz) | sure | taught | lesson 01 part 2: "Each pair of tags makes its own paragraph" |

## 9. 09-a-menu-in-one-long-sentence
```json
{"7": 1, "8": {"1": ["<ul>"], "2": ["<li>"], "3": ["</li>"], "4": ["<li>"], "5": ["</li>"], "6": ["<li>"], "7": ["</li>"], "8": ["</ul>"]}, "11": {"1": "ul", "2": "li"}, "12": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "13": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part 1: "The browser puts each item on its own line, with a dot in front of it" |
| 8 (tap_build_code) | sure | taught | part 1: "`<ul>` and `</ul>` go round a whole list"; "`<li>` and `</li>` go round each item" |
| 11 (fill_blank_code) | sure | taught | same sentences |
| 12 (fill_blank_code) | sure | taught | same sentences; part 3: "Close the list after its last item" |
| 13 (quiz) | sure | taught | part 3: "make a `ul` with an `li` for each"; part 2: "Bread and cheese are two things to eat, but they are in one item" |

## 10. 10-first-this-then-that
```json
{"7": 2, "8": {"1": "<ol>", "2": "</ol>"}, "11": {"1": "ul", "2": "ol"}, "12": {"1": "<ol>", "2": "<li>", "3": "</li>", "4": "</ol>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part 1: "The browser puts a number in front of each item, starting at 1. You do not type the numbers." |
| 8 (multiple_choice_code) | sure | taught | part 1: "`<ol>` and `</ol>` go round a list whose order matters" |
| 11 (fill_blank_code) | sure | taught | part 3: "If the list is now wrong, its order matters, so use `<ol>`. If it is just as good, use `<ul>`" |
| 12 (fill_blank_code) | sure | taught | part 1: "Its items are `li` elements, as in a `ul`" |
| 13 (quiz) | sure | worked out | part 3, the swap test, tried on each of the three lists |

## 11. 11-the-line-that-is-not-an-item
```json
{"7": 1, "8": {"1": ["<li>", "Fill the bird bath", "</li>"]}, "11": 0, "12": {"1": "h2"}, "13": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "14": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part 1: "with no bullet or number. In an `ol`, it does not count it either". Option numbers and answer numbers differ here (option 1 says "2"), which made me look twice. |
| 8 (tap_build_code) | sure | taught | part 1: "there may only be `li` elements" |
| 11 (quiz) | sure | taught | part 3: "Put it above the list, before `<ul>` or `<ol>`" |
| 12 (fill_blank_code) | sure | taught | lesson 04 part 1: "`<h2>` names a part of the page" |
| 13 (fill_blank_code) | sure | taught | lesson 09 part 1, the `ul` and `li` sentences |
| 14 (quiz) | sure | taught | part 1, only `li` directly inside. That bare text also counts as "anything else" is a small step, but the right option does not depend on it. |

## 12. 12-three-kinds-of-soup
```json
{"7": 0, "8": {"1": ["<ul>"], "2": ["</ul>", "</li>"]}, "11": 2, "12": {"1": "<ul>", "2": "</ul>", "3": "</li>"}, "13": {"1": "<li>", "2": "<ul>", "3": "</li>", "4": "</ul>"}, "14": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | part 1: "It goes after the item's words and before the item's `</li>`". All on one line, it takes careful reading. |
| 8 (tap_build_code) | sure | taught | same sentence; "Its `</li>` comes after that list" |
| 11 (quiz) | sure | taught | part 3: "In `<li>Soup</li><ul>` the item ends before the smaller list starts ... it belongs to no item" |
| 12 (fill_blank_code) | sure | taught | parts 1 and 2, same pattern |
| 13 (fill_blank_code) | sure | taught | part 1 for the shape; the question says "bulleted". A `ul` inside an `ol` had not been shown, but nothing depended on it. |
| 14 (quiz) | sure | taught | parts 1 and 3, same sentences |

## 13. 13-chapter-quiz-lists
```json
{"3": {"1": "h2", "2": "h3"}, "4": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "5": 0, "6": {"1": "<ol>", "2": "</ol>"}, "7": {"1": ["<li>", "Go in by the side door", "</li>"]}, "8": 1, "9": {"1": "</li>", "2": "</ul>"}, "10": 2, "11": {"1": ["<ul>"], "2": ["</ul>", "</li>"]}, "12": {"1": "</li>", "2": "</ul>", "3": "</li>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | lesson 04 part 1, the levels sentence |
| 4 (fill_blank_code) | sure | taught | lesson 10 part 3: "If it is just as good, use `<ul>`"; lesson 09 part 1 for the tags |
| 5 (quiz) | sure | taught | lesson 10 part 1: "a list whose order matters" |
| 6 (fill_blank_code) | sure | taught | lesson 10 part 1: "The browser puts a number in front of each item" |
| 7 (tap_build_code) | sure | taught | lesson 11 part 1: only `li` directly inside a list |
| 8 (quiz) | sure | taught | lesson 11 part 1: "In an `ol`, it does not count it either" |
| 9 (multiple_choice_code) | sure | taught | lesson 09 part 3: "Close the list after its last item" |
| 10 (quiz) | sure | taught | lesson 09 part 3: "Without `</ul>` ... the next paragraph is set in from the left like the items". It is said once and not practised before this card; lesson 11 part 1 ("with no bullet or number") rules out option 0. |
| 11 (tap_build_code) | sure | taught | lesson 12 part 1: "after the item's words and before the item's `</li>`" |
| 12 (fill_blank_code) | sure | taught | lesson 12 parts 1 and 3; the question also gives the closing order |
| 13 (quiz) | sure | taught | lesson 12 parts 1 and 3 |

## 14. pool-lists (pool)
```json
{"1": 1, "2": {"1": ["<ul>"], "2": ["<li>", "Games", "</li>"], "3": ["</ul>"]}, "3": {"1": "ul", "2": "li"}, "4": 0, "5": 1, "6": {"1": "<ol>", "2": "</ol>"}, "7": {"1": "<ol>", "2": "</ol>"}, "8": 2, "9": 2, "10": {"1": ["<h2>Pool rules</h2>", "<ul>"]}, "11": {"1": "<li>", "2": "</li>"}, "12": 0, "13": 2, "14": {"1": ["<ul>"], "2": ["</ul>", "</li>"]}, "15": {"1": "<ul>", "2": "</ul>", "3": "</li>"}, "16": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | half sure | worked out | lesson 09 part 2: "The `ul` holds the list and has no bullet of its own"; part 6: two `ul` with no `li` "have no items at all"; lesson 11 part 1: anything else in a list shows "with no bullet or number". No lesson says outright how bare words in a `ul` look, so "one line" is inferred from nothing splitting them. |
| 2 (tap_build_code) | sure | taught | lesson 09 part 1, the `ul` and `li` sentences |
| 3 (fill_blank_code) | sure | taught | same |
| 4 (quiz) | sure | taught | lesson 09 part 3: "when a sentence names several things of one kind and their order makes no difference, make a `ul`". Option 2 is also a list, but in order (lesson 10). |
| 5 (quiz) | sure | taught | lesson 10 part 3: "ol gives each step its number, so there is one place to start" |
| 6 (multiple_choice_code) | sure | taught | lesson 10 part 1: "a list whose order matters" |
| 7 (fill_blank_code) | sure | taught | lesson 10 part 1: "The browser puts a number in front of each item" |
| 8 (quiz) | sure | taught | lesson 10 part 1: "If you add a step in the middle, the browser numbers the steps after it again" |
| 9 (quiz) | sure | taught | lesson 11 part 1: "The browser still shows anything else you put there, but with no bullet or number" |
| 10 (tap_build_code) | sure | taught | lesson 11 part 3: "Put it above the list, before `<ul>` or `<ol>`" |
| 11 (fill_blank_code) | sure | taught | lesson 11 part 1: only `li` directly inside, and the example `<li><strong>Unplug the lamp</strong></li>` |
| 12 (quiz) | sure | taught | lesson 11 part 1: the same example, and "Other elements can go inside an `li`" |
| 13 (quiz) | sure | taught | lesson 12 part 1: "under the item that it belongs to"; part 2: the smaller list "opens before the `</li>` of Cake, so it is inside that item" |
| 14 (tap_build_code) | sure | taught | lesson 12 part 1 for the place; lesson 10 part 3 for `ul` when the order does not matter |
| 15 (fill_blank_code) | sure | taught | lesson 12 part 1: "after the item's words and before the item's `</li>`" |
| 16 (quiz) | sure | taught | lesson 12 part 3: "give them a list of their own, before that item's `</li>`" |

No question left me unable to tell what it wanted, and I never had two answers that both looked right.
