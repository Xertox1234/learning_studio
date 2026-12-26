I worked through all 30 folders and answered every scored card. Nothing came out as "not taught".

**About the run**
- I opened one part at a time, with one slip. I opened 01/part-12 (no question) and 02/part-01 in the same step, with no answer pending. It affected no answer.
- I could not watch the explainer in 23 (card 1), so no answer relies on it.
- Every follow-up part says "Correct", whatever was answered. Don't read that line as a mark of my answers.
- In the tables, "pNN" is the part where I found the teaching, in the same folder unless another is named. "Title" and "question" mean the card's own wording.

## 01-two-notices-in-one-lump
```json
{"1": 0, "2": {"1": ["<p>", "Soup is hot.", "</p>"]}, "3": {"1": "Bread"}, "4": 2, "5": {"1": ["<", "/", "p", ">"]}, "6": {"1": ["<p>"], "2": ["</p>"], "3": ["<p>"], "4": ["</p>"]}, "7": 1, "8": {"1": "p"}, "9": {"1": "<p>", "2": "</p>"}, "10": {"1": "<p>", "2": "</p>", "3": "<p>", "4": "</p>"}, "11": 2}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | question: "p is short for paragraph" |
| 2 (tap_build) | sure | taught | title: "opening tag, your words, then the closing tag, which has a slash" |
| 3 (fill_blank) | sure | taught | title: "Type Bread" |
| 4 (quiz) | sure | taught | question: "a slash before the letter" |
| 5 (tap_build) | sure | taught | p05: "In `</p>` the slash comes right after the first bracket" |
| 6 (tap_build) | sure | taught | title: "its own pair of tags" |
| 7 (quiz) | sure | taught | p07: "Each paragraph starts on a new line" |
| 8 (fill_blank) | sure | taught | p01: "p is short for paragraph" |
| 9 (fill_blank) | sure | taught | p03 and p05: finished code with both tags |
| 10 (fill_blank) | sure | taught | p07: finished code with two paragraphs |
| 11 (quiz) | sure | taught | p11: "Joe had pressed Enter ... but they still ran together" |

## 02-what-is-this-page-called
```json
{"7": 2, "8": {"1": "<h1>", "2": "</h1>"}, "11": 0, "12": {"1": "h1"}, "13": {"1": "<h1>", "2": "</h1>"}, "14": 1}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 7 (quiz) | sure | taught | p01: "shows a main heading large and bold" |
| 8 (multiple_choice) | sure | taught | p01: "`<h1>` and `</h1>` mark the main heading" |
| 11 (quiz) | sure | taught | p03: "the words that say what the whole page is about" |
| 12 (fill_blank) | sure | taught | p01, same words as card 8 |
| 13 (fill_blank) | sure | taught | p01 and p03, finished code |
| 14 (quiz) | sure | taught | p01: h is for heading, "1 means the top one" |

## 03-the-heading-that-would-not-stop
```json
{"7": 1, "8": {"1": "</h1>"}, "11": {"1": "</h1>"}, "12": {"1": "</h1>", "2": "</p>"}, "13": 2}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 7 (quiz) | sure | taught | p01: "carries on with an element until it finds the closing tag" |
| 8 (multiple_choice) | sure | taught | p01: "The slash in `</h1>` ends the heading" |
| 11 (fill_blank) | sure | taught | p03: "same name as the opening tag, with a slash" |
| 12 (fill_blank) | sure | taught | p03: "give each opening tag its closing tag" |
| 13 (quiz) | sure | taught | p01: "If you leave the slash out, you have written another opening tag" |

## 04-which-part-belongs-where
```json
{"7": 0, "8": {"1": "h2", "2": "h2", "3": "h3"}, "11": {"1": "h2", "2": "h3"}, "12": {"1": "<h2>", "2": "</h2>"}, "13": 2}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 7 (quiz) | sure | taught | p01: "An `<h2>` belongs to the `<h1>`" |
| 8 (multiple_choice) | sure | taught | p01: h2 "names a part of the page", h3 "a part of that part" |
| 11 (fill_blank) | sure | taught | p01, same words |
| 12 (fill_blank) | sure | taught | p01: h2 "names a part of the page" |
| 13 (quiz) | sure | taught | p03: "Do not jump from `<h1>` to `<h3>`, or it looks as if a part is missing" |

## 05-the-line-nobody-noticed
```json
{"7": 2, "8": {"1": ["<strong>", "side door", "</strong>"]}, "11": {"1": "strong"}, "12": {"1": "<strong>", "2": "</strong>"}, "13": 0}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 7 (quiz) | sure | taught | p01: strong marks the words; "the rest of the sentence stays as it is" |
| 8 (tap_build) | sure | taught | p01: "right round those words" |
| 11 (fill_blank) | sure | taught | p01: "words ... that the reader must not miss" |
| 12 (fill_blank) | sure | taught | p01, same words |
| 13 (quiz) | sure | taught | p03: "The more you mark, the less each one stands out" |

## 06-tags-that-cross-over
```json
{"7": 1, "8": {"1": ["</strong>", "</p>"]}, "11": {"1": "</strong>", "2": "</p>"}, "12": {"1": "<strong>", "2": "</strong>", "3": "</h1>"}, "13": 0}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 7 (quiz) | sure | worked out | p01: "`strong` closes, then `p` closes", so between the two only p is open |
| 8 (tap_build) | sure | taught | title: "the inner one before the outer one" |
| 11 (fill_blank) | sure | taught | p03: "the element you opened last is the one you close first" |
| 12 (fill_blank) | sure | taught | p03, same rule |
| 13 (quiz) | sure | taught | p03, same rule |

## 07-say-it-out-loud
```json
{"7": 2, "8": {"1": ["<em>", "one", "</em>"]}, "11": {"1": "em"}, "12": {"1": "<em>", "2": "</em>", "3": "</strong>", "4": "</p>"}, "13": {"1": "h2"}, "14": 1}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 7 (quiz) | sure | taught | p01: "it picks the word out from others: one lamp, and not two" |
| 8 (tap_build) | sure | taught | p01: "`<em>` and `</em>` mark a stressed word" |
| 11 (fill_blank) | sure | taught | p01, same words; the title says "Stress the word" |
| 12 (fill_blank) | sure | taught | p01 for em; 06 p03 for the closing order |
| 13 (fill_blank) | sure | taught | 04 p01: h2 "names a part of the page" |
| 14 (quiz) | sure | worked out | p01: "picks the word out from others", so morning and not afternoon |

## 08-chapter-quiz-text-on-a-page
```json
{"3": {"1": "h1"}, "4": {"1": "<p>", "2": "</p>"}, "5": 1, "6": {"1": "</h2>", "2": "</p>"}, "7": {"1": "h2", "2": "h3"}, "8": {"1": ["<strong>", "Mondays", "</strong>"]}, "9": 0, "10": {"1": "<em>", "2": "</em>"}, "11": {"1": "</strong>", "2": "</p>"}, "12": 2, "13": 2}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 3 (fill_blank) | sure | taught | 04 p01: "`<h1>` names the whole page" |
| 4 (fill_blank) | sure | taught | 01 p03: a whole paragraph |
| 5 (quiz) | sure | taught | 03 p01: a missing slash starts another heading |
| 6 (multiple_choice) | sure | taught | 03 p03: "same name as the opening tag, with a slash" |
| 7 (fill_blank) | sure | taught | 04 p01: the levels |
| 8 (tap_build) | sure | taught | 05 p01: "must not miss" |
| 9 (quiz) | sure | taught | 07 p01: "picks the word out from others" |
| 10 (fill_blank) | sure | taught | 07 p01: em marks a stressed word |
| 11 (fill_blank) | sure | taught | 06 p03: last opened, first closed |
| 12 (quiz) | sure | taught | 06 p03, same rule |
| 13 (quiz) | sure | taught | 01 p07: each pair of tags makes one paragraph |

## 09-a-menu-in-one-long-sentence
```json
{"7": 1, "8": {"1": ["<ul>"], "2": ["<li>"], "3": ["</li>"], "4": ["<li>"], "5": ["</li>"], "6": ["<li>"], "7": ["</li>"], "8": ["</ul>"]}, "13": {"1": "ul", "2": "li"}, "14": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "15": 2}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 7 (quiz) | sure | taught | p01: "each item on its own line, with a dot in front" |
| 8 (tap_build) | sure | taught | p01: ul goes round the list, li round each item |
| 13 (fill_blank) | sure | taught | p01, same words |
| 14 (fill_blank) | sure | taught | p01, same words; "Close the list after its last item" (p03) |
| 15 (quiz) | sure | taught | p03: "make a `ul` with an `li` for each" |

## 10-first-this-then-that
```json
{"7": 2, "8": {"1": "<ol>", "2": "</ol>"}, "11": {"1": "ul", "2": "ol"}, "12": {"1": "<ol>", "2": "<li>", "3": "</li>", "4": "</ol>"}, "13": 0}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 7 (quiz) | sure | taught | p01: "a number in front of each item, starting at 1" |
| 8 (multiple_choice) | sure | taught | p01: ol is for "a list whose order matters" |
| 11 (fill_blank) | sure | taught | p03: the test of swapping two items |
| 12 (fill_blank) | sure | taught | p01: ol, with `li` items "as in a `ul`" |
| 13 (quiz) | sure | taught | p03: the swap test |

## 11-the-line-that-is-not-an-item
```json
{"7": 1, "8": {"1": ["<li>", "Fill the bird bath", "</li>"]}, "11": 0, "12": {"1": "h2"}, "13": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "14": 2}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 7 (quiz) | sure | taught | p01: "In an `ol`, it does not count it either" |
| 8 (tap_build) | sure | taught | p01: "there may only be `li` elements" |
| 11 (quiz) | sure | taught | p03: "Put it above the list" |
| 12 (fill_blank) | sure | taught | 04 p01: h2 "names a part of the page" |
| 13 (fill_blank) | sure | taught | 09 p01: ul and li |
| 14 (quiz) | sure | taught | p01: only `li` directly inside a list |

## 12-three-kinds-of-soup
```json
{"7": 0, "8": {"1": ["<ul>"], "2": ["</ul>", "</li>"]}, "11": 2, "12": {"1": "<ul>", "2": "</ul>", "3": "</li>"}, "13": {"1": "<li>", "2": "<ul>", "3": "</li>", "4": "</ul>"}, "14": 1}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 7 (quiz) | sure | taught | p01: the smaller list goes "after the item's words and before the item's `</li>`" |
| 8 (tap_build) | sure | taught | title: "Close the smaller list before the item" |
| 11 (quiz) | sure | taught | p03: "it belongs to no item" |
| 12 (fill_blank) | sure | taught | p01 example and p03 |
| 13 (fill_blank) | sure | taught | p01 example. Longest puzzle so far, but each gap repeats |
| 14 (quiz) | sure | taught | p03: "a list of their own, before that item's `</li>`" |

## 13-chapter-quiz-lists
```json
{"3": {"1": "h2", "2": "h3"}, "4": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "5": 0, "6": {"1": "<ol>", "2": "</ol>"}, "7": {"1": ["<li>", "Go in by the side door", "</li>"]}, "8": 1, "9": {"1": "</li>", "2": "</ul>"}, "10": 2, "11": {"1": ["<ul>"], "2": ["</ul>", "</li>"]}, "12": {"1": "</li>", "2": "</ul>", "3": "</li>"}, "13": 0}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 3 (fill_blank) | sure | taught | 04 p01: the levels |
| 4 (fill_blank) | sure | taught | 10 p03: "If it is just as good, use `<ul>`" |
| 5 (quiz) | sure | taught | 10 p03: the swap test |
| 6 (fill_blank) | sure | taught | 10 p01: ol numbers its items |
| 7 (tap_build) | sure | taught | 11 p01: only `li` gets a number |
| 8 (quiz) | sure | taught | 11 p01: anything else is not counted |
| 9 (multiple_choice) | sure | taught | 09 p03: "Close the list after its last item" |
| 10 (quiz) | sure | taught | 09 p03: "the next paragraph is set in from the left like the items" |
| 11 (tap_build) | sure | taught | 12 p01, and the title |
| 12 (fill_blank) | sure | taught | 12 p01 example; title "inner ones before the outer ones" |
| 13 (quiz) | sure | taught | 12 p01 |

## 14-an-address-nobody-can-press
```json
{"1": 0, "2": {"1": ["<a href=\"https://seedswap.example\">", "Seed swap", "</a>"]}, "3": {"1": ["<a", "href=", "\"https://seedswap.example\"", ">"]}, "4": 2, "5": {"1": ["<a href=\"https://seedswap.example\">"], "2": ["</a>"]}, "6": 1, "7": {"1": ["</a>"]}, "8": {"1": "href"}, "9": {"1": "a", "2": "href"}, "10": {"1": "<p>", "2": "href", "3": "</a>", "4": "</p>"}, "11": 1}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | question: "The address goes inside the opening tag, after href" |
| 2 (tap_build) | sure | taught | title gives the order |
| 3 (tap_build) | sure | taught | title gives the order |
| 4 (quiz) | sure | taught | p03: "The address does not show" |
| 5 (tap_build) | sure | taught | p02: "The `a` tags go round the words" |
| 6 (quiz) | sure | taught | p02: "`href` says where the link goes" |
| 7 (tap_build) | sure | taught | p06: "The link ends after swap", ended by `</a>` |
| 8 (fill_blank) | sure | taught | p04: "href is an attribute" |
| 9 (fill_blank) | sure | taught | p01: "The a tag"; p04: href |
| 10 (fill_blank) | sure | taught | p06 finished code; 06 p03 for the order |
| 11 (quiz) | sure | taught | p04: name, equals sign, value in quote marks |

## 15-the-link-that-vanished
```json
{"1": 0, "2": {"1": ["\""]}, "3": 0, "4": {"1": ["\""]}, "5": {"1": ["\""], "2": ["\""]}, "6": 2, "7": 2, "8": {"1": ["\""], "2": ["\""], "3": ["\""], "4": ["\""]}, "9": {"1": "a", "2": "href"}, "10": 0, "11": 1}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | question: "one at each end" |
| 2 (tap_build) | sure | taught | title. There is only one piece, so no choice to make |
| 3 (quiz) | sure | taught | p03: "took everything after the first one as part of the address" |
| 4 (tap_build) | sure | taught | title. Again only one piece |
| 5 (tap_build) | sure | taught | title: "must be the same kind". With two of ", that has to be the pair |
| 6 (quiz) | sure | taught | p06: "If it starts with " ... looking for another "" |
| 7 (quiz) | sure | taught | p03 and p04: the rest of the page is swallowed |
| 8 (tap_build) | sure | taught | p05 and p06: the same kind at both ends |
| 9 (fill_blank) | sure | taught | 14 p01 and p04 |
| 10 (quiz) | sure | taught | p08: "The page stops where the opening tag starts" |
| 11 (quiz) | sure | taught | p02: first mark starts the address, second ends it |

## 16-next-door-on-the-same-site
```json
{"1": 0, "2": {"1": ["<a href=\"garden.html\">", "See the garden", "</a>"]}, "3": 2, "4": {"1": ["<a href=\"", "garden.html", "\">"]}, "5": 0, "6": {"1": ["\""]}, "7": {"1": "workshop.html"}, "8": 1, "9": {"1": "href", "2": "kitchen.html"}, "10": {"1": "a", "2": "href", "3": "index.html"}, "11": 2, "12": 0}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | question: "the file's name ends in .html" |
| 2 (tap_build) | sure | taught | title |
| 3 (quiz) | sure | taught | p03: "on the same site as the page you are on" |
| 4 (tap_build) | sure | taught | p03: "the file name is enough" |
| 5 (quiz) | sure | taught | p05: "would look for a whole website called garden.html" |
| 6 (tap_build) | sure | taught | 15 p06: same kind of mark |
| 7 (fill_blank) | sure | taught | p03: workshop.html with "Mend a lamp"; list in the title |
| 8 (quiz) | sure | taught | question: "called index.html" |
| 9 (fill_blank) | sure | taught | 14 p04 for href; soup belongs to the kitchen throughout |
| 10 (fill_blank) | sure | taught | p08: "a file called index.html". The title gives no file list, so I had to remember it |
| 11 (quiz) | sure | taught | p06: "`https://` starts the address of a website" |
| 12 (quiz) | sure | taught | question: "whole file name" |

## 17-click-here-for-what
```json
{"1": 1, "2": {"1": ["Soup in the kitchen"], "2": ["Bus times"]}, "3": 2, "4": 1, "5": 2, "6": {"1": ["<a href=\"", "garden.html", "\">", "Jobs in the garden", "</a>"]}, "7": 0, "8": {"1": "gallery.html"}, "9": {"1": "a", "2": "href"}, "10": 1, "11": 0}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | question: "Good link words say where the link goes" |
| 2 (tap_build) | sure | taught | title and p02 |
| 3 (quiz) | sure | taught | p02: "tells you what you get, even if you read nothing else" |
| 4 (quiz) | sure | taught | p02, same words |
| 5 (quiz) | sure | taught | p01 and p02 |
| 6 (tap_build) | sure | taught | 16 p05 for the link; 15 p06 for the mark; p01 for the words |
| 7 (quiz) | sure | worked out | p01: "say where the link goes", so two different places need two names |
| 8 (fill_blank) | sure | taught | 16 p06: gallery.html is the link on "photographs" |
| 9 (fill_blank) | sure | taught | 14 p01 and p04 |
| 10 (quiz) | sure | taught | p09: "The words of a link are a promise" |
| 11 (quiz) | sure | taught | p01 and p05 |

## 18-which-part-do-you-mean
```json
{"1": 0, "2": {"1": ["<h2", "id=\"soup\"", ">"]}, "3": 1, "4": {"1": ["id=\"lamp-kit\""], "2": ["id=\"bike-kit\""]}, "5": 2, "6": 0, "7": {"1": ["\""]}, "8": {"1": "id"}, "9": {"1": "h3"}, "10": {"1": "id", "2": "show"}, "11": 2}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | question: "The attribute id gives it one" |
| 2 (tap_build) | sure | taught | title |
| 3 (quiz) | sure | taught | p03: "The page shows the heading, and not its name" |
| 4 (tap_build) | sure | taught | title: "no spaces ... joined with a hyphen". "Kit" is never explained, but bike and lamp are enough |
| 5 (quiz) | sure | taught | p02: "The name is the value of `id`" |
| 6 (quiz) | sure | taught | p06: "If two parts share one, a link goes to the first" |
| 7 (tap_build) | sure | taught | 15 p06 |
| 8 (fill_blank) | sure | taught | p01 |
| 9 (fill_blank) | sure | taught | 04 p01, and the title "one level down" |
| 10 (fill_blank) | sure | taught | title names both parts; p01 for id |
| 11 (quiz) | sure | taught | p02 |

## 19-straight-to-the-soup
```json
{"1": 0, "2": {"1": ["<a href=\"", "#", "soup", "\">"]}, "3": 1, "4": {"1": ["\"#flatbread\""], "2": ["\"flatbread\""]}, "5": 2, "6": {"1": ["\""]}, "7": {"1": "#rain"}, "8": 0, "9": {"1": "opening-times"}, "10": {"1": "a", "2": "href"}, "11": 2, "12": {"1": "href", "2": "#jobs", "3": "id"}, "13": 1}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | question: "# means a part of this page" |
| 2 (tap_build) | sure | taught | title |
| 3 (quiz) | sure | taught | p03: "The id is soup, with no #" |
| 4 (tap_build) | sure | taught | title |
| 5 (quiz) | sure | taught | p05: "pressing the link leaves you where you are" |
| 6 (tap_build) | sure | taught | 15 p06 |
| 7 (fill_blank) | sure | taught | p02 and p03 |
| 8 (quiz) | sure | taught | p01 |
| 9 (fill_blank) | sure | taught | p03 and p04 |
| 10 (fill_blank) | sure | taught | 14 p01 and p04 |
| 11 (quiz) | sure | taught | 17 p01 |
| 12 (fill_blank) | sure | taught | p05: "The link asks and the id answers" |
| 13 (quiz) | sure | taught | p08: "letter for letter, capitals too" |

## 20-one-menu-for-the-whole-site
```json
{"1": 2, "2": {"1": ["<li>", "<a href=\"kitchen.html\">", "Kitchen", "</a>", "</li>"]}, "3": {"1": ["<ul>"], "2": ["</ul>"]}, "4": 1, "5": {"1": ["\""]}, "6": 0, "7": {"1": ["<li>"], "2": ["</li>"]}, "8": {"1": "workshop.html", "2": "gallery.html"}, "9": {"1": "href", "2": "index.html"}, "10": {"1": "</a>", "2": "</li>", "3": "</ul>"}, "11": {"1": "<li>", "2": "a", "3": "href", "4": "gallery.html", "5": "</a>", "6": "</li>"}, "12": 0}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | question: "Each link goes inside an item of its own" |
| 2 (tap_build) | sure | taught | p02: "The item goes round the link" |
| 3 (tap_build) | sure | taught | 09 p01: ul goes round the whole list |
| 4 (quiz) | sure | taught | p03: "opened last, so it is closed first" |
| 5 (tap_build) | sure | taught | 15 p06 |
| 6 (quiz) | sure | taught | 17 p01 |
| 7 (tap_build) | sure | taught | p02: "Only `li` may stand directly in a list" |
| 8 (fill_blank) | sure | taught | title lists the files |
| 9 (fill_blank) | sure | taught | 16 p08: index.html; listed again in p08 here |
| 10 (fill_blank) | sure | taught | p03; 06 p03 |
| 11 (fill_blank) | sure | taught | p03 finished code. Six gaps, but all practised |
| 12 (quiz) | sure | taught | p02; 14 p04 |

## 21-chapter-quiz-links
```json
{"1": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "2": {"1": ["<li>", "<a href=\"kitchen.html\">", "Kitchen", "</a>", "</li>"]}, "3": 1, "4": {"1": "a", "2": "href"}, "5": 2, "6": {"1": ["\""], "2": ["\""]}, "7": {"1": "href", "2": "workshop.html"}, "8": 0, "9": 1, "10": {"1": "id"}, "11": {"1": "#seed-day"}, "12": 2, "13": 0}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (fill_blank) | sure | taught | 20 p04; title "in any order" points to ul (10 p03) |
| 2 (tap_build) | sure | taught | 20 p03 |
| 3 (quiz) | sure | taught | 20 p02 |
| 4 (fill_blank) | sure | taught | 14 p01 and p04 |
| 5 (quiz) | sure | taught | 15 p04: the next paragraph goes too |
| 6 (tap_build) | sure | taught | 15 p05 and p06 |
| 7 (fill_blank) | sure | taught | title names the workshop and lists the files |
| 8 (quiz) | sure | taught | question: "whole file name"; 16 p06 on https:// |
| 9 (quiz) | sure | taught | 17 p01 |
| 10 (fill_blank) | sure | taught | 18 p01 |
| 11 (fill_blank) | sure | taught | 19 p02 |
| 12 (quiz) | sure | taught | 18 p07: "Give each part a name of its own" |
| 13 (quiz) | sure | taught | 19 p09 |

## 22-an-address-on-one-line
```json
{"1": 1, "2": {"1": ["Maple Yard", "<br>", "12 Mill Lane"]}, "3": {"1": ["<br>"], "2": ["<br>"]}, "4": 2, "5": {"1": ["<br>"], "2": ["</p>"]}, "6": 0, "7": {"1": "br"}, "8": {"1": "<br>", "2": "<br>"}, "9": {"1": "</h1>", "2": "<br>", "3": "</p>"}, "10": 0, "11": 1}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | question: "The br tag starts a new line" |
| 2 (tap_build) | sure | taught | title gives the order |
| 3 (tap_build) | sure | taught | p01; title "in one paragraph" rules out `</p>` |
| 4 (quiz) | sure | taught | p04: "each new line on the page needs its own br" |
| 5 (tap_build) | sure | taught | title; p01; 03 p03 for `</p>` |
| 6 (quiz) | sure | taught | p01: "it has no closing tag" |
| 7 (fill_blank) | sure | taught | p01 |
| 8 (fill_blank) | sure | taught | p01 and p04 |
| 9 (fill_blank) | sure | taught | p01; 03 p03 for the closing tags |
| 10 (quiz) | sure | worked out | p01 (br has no closing tag) and 03 p03 (each opening tag gets one), so only p is left |
| 11 (quiz) | sure | taught | p07: "A `br` has no closing tag" |

## 23-the-empty-gallery-wall
```json
{"2": 0, "3": {"1": ["<img", "src=\"lanterns.jpg\"", ">"]}, "4": 1, "5": {"1": "sunset.jpg"}, "6": 2, "7": {"1": ["\""]}, "8": {"1": "img"}, "9": {"1": "img", "2": "src"}, "10": 2, "11": {"1": "img", "2": "src", "3": "lanterns.jpg", "4": "<p>", "5": "</p>"}, "12": 1}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 2 (quiz) | sure | taught | question: "Its src attribute names the picture's file" |
| 3 (tap_build) | sure | taught | title: "one tag that stands alone" |
| 4 (quiz) | sure | taught | p01, same words as card 2 |
| 5 (fill_blank) | sure | taught | title: "the sun going down", with the three files listed |
| 6 (quiz) | sure | taught | p05: "There was no picture until the whole name was right" |
| 7 (tap_build) | sure | taught | 15 p06 |
| 8 (fill_blank) | sure | taught | p01 |
| 9 (fill_blank) | sure | taught | p01 |
| 10 (quiz) | sure | taught | p03: "it has no closing tag" |
| 11 (fill_blank) | sure | taught | p01; 01 p03 for p |
| 12 (quiz) | sure | taught | p01 |

## 24-tell-me-what-is-in-it
```json
{"1": 1, "2": {"1": ["alt=", "\"Three paper lanterns at night\""]}, "3": {"1": ["alt=", "\"Two small boats on a lake\""]}, "4": 0, "5": {"1": "Three bright flowers"}, "6": 2, "7": 0, "8": {"1": ["\""]}, "9": {"1": "alt"}, "10": {"1": "src", "2": "alt"}, "11": {"1": "img", "2": "src", "3": "alt"}, "12": 2}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | question: "it reads the words in the alt attribute" |
| 2 (tap_build) | sure | taught | title |
| 3 (tap_build) | sure | taught | p02: "`alt` says what is in the picture" |
| 4 (quiz) | sure | taught | p04: "shows the words from alt in its place" |
| 5 (multiple_choice) | sure | taught | p02, same words as card 3 |
| 6 (quiz) | sure | taught | p03 and p04 |
| 7 (quiz) | half sure | worked out | p02 says alt tells what is in the picture, and option 1 does that too. "Use this door" in the question tipped me to the one that says which door. The rule "Ask what the picture is there to tell" comes only after the answer |
| 8 (tap_build) | sure | taught | 15 p06 |
| 9 (fill_blank) | sure | taught | p01 |
| 10 (fill_blank) | sure | taught | 23 p01; p01 |
| 11 (fill_blank) | sure | taught | 23 p01; p01 |
| 12 (quiz) | sure | taught | 23 p01; p02 |

## 25-just-a-line-of-leaves
```json
{"1": 0, "2": {"1": ["alt=", "\"\""]}, "3": 1, "4": 2, "5": 0, "6": {"1": ["alt=\"Three bright flowers\""], "2": ["alt=\"\""]}, "7": {"1": ["<img", "src=\"dots.jpg\"", "alt=\"\"", ">"]}, "8": 1, "9": {"1": "alt"}, "10": {"1": "img", "2": "src", "3": "alt"}, "11": 2}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | question: "two quote marks with nothing between them" |
| 2 (tap_build) | sure | taught | title |
| 3 (quiz) | sure | taught | p03: "a screen reader now passes over them" |
| 4 (quiz) | sure | taught | p03: "it may read out the name of the file" |
| 5 (quiz) | sure | worked out | p01: decoration is "only there to look nice"; a map and a lamp to bring are not |
| 6 (tap_build) | sure | taught | p01; 24 p02 |
| 7 (tap_build) | sure | taught | title gives the order; p01 for the empty alt |
| 8 (quiz) | sure | taught | p07: "The flowers tell people something, so they get words" |
| 9 (fill_blank) | sure | taught | p01 |
| 10 (fill_blank) | sure | taught | 23 p01; p01 |
| 11 (quiz) | sure | taught | p03 |

## 26-the-page-that-jumps
```json
{"1": 0, "2": {"1": ["width=\"240\"", "height=\"120\""]}, "3": {"1": ["width=\"240\"", "height=\"120\""]}, "4": 1, "5": {"1": "120"}, "6": 2, "7": {"1": ["\""]}, "8": {"1": "height"}, "9": {"1": "height", "2": "width"}, "10": {"1": "src", "2": "alt", "3": "width", "4": "height"}, "11": 1}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | question: "The width attribute says how wide a picture is" |
| 2 (tap_build) | sure | taught | title: "first its width, then its height" |
| 3 (tap_build) | sure | taught | title "width first"; p03 finished code |
| 4 (quiz) | sure | taught | p01: "everything below it moves down" |
| 5 (multiple_choice) | sure | worked out | title: "twice as wide as it is high", so half of 240 |
| 6 (quiz) | sure | taught | p03: "knows its size before the picture arrives" |
| 7 (tap_build) | sure | taught | 15 p06 |
| 8 (fill_blank) | sure | taught | p02: height "says how high it is" |
| 9 (fill_blank) | sure | taught | p09: "height goes from top to bottom, and width from side to side" |
| 10 (fill_blank) | sure | taught | 23 p01; 24 p01; p09 |
| 11 (quiz) | sure | taught | p01, p02; p04 says there is no size attribute |

## 27-whose-picture-is-this
```json
{"1": 1, "2": {"1": ["<figcaption>", "Paper lanterns, by Shard", "</figcaption>"]}, "3": {"1": ["<figure>"], "2": ["</figure>"]}, "4": {"1": ["Sunset, by a visitor"], "2": ["Flowers, by Joe"]}, "5": 2, "6": 0, "7": 1, "8": {"1": "figcaption"}, "9": {"1": "figure", "2": "alt"}, "10": {"1": "</figcaption>", "2": "</figure>"}, "11": {"1": "figure", "2": "figcaption"}, "12": 0}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | question: "goes round a picture and the words that belong to it" |
| 2 (tap_build) | sure | taught | title |
| 3 (tap_build) | sure | taught | p01, same words as card 1 |
| 4 (tap_build) | sure | taught | alt and file names match the captions |
| 5 (quiz) | sure | taught | p03: "The caption shows under the picture" |
| 6 (quiz) | sure | taught | p02 for the caption; 24 p03: alt is "not for people who can see the picture" |
| 7 (quiz) | sure | taught | 06 p03 |
| 8 (fill_blank) | sure | taught | p02 |
| 9 (fill_blank) | sure | taught | p01; 24 p01 |
| 10 (fill_blank) | sure | taught | 06 p03; p03 finished code |
| 11 (fill_blank) | sure | taught | p01 and p02 |
| 12 (quiz) | sure | taught | p03: "Both are inside the figure, so they belong together" |

## 28-press-the-picture
```json
{"1": 2, "2": {"1": ["<a href=\"kitchen.html\">"], "2": ["</a>"]}, "3": {"1": ["alt=", "\"The garden\""]}, "4": 0, "5": 1, "6": 2, "7": {"1": ["\""]}, "8": {"1": "href", "2": "workshop.html"}, "9": {"1": "src", "2": "alt"}, "10": {"1": "</a>", "2": "</p>"}, "11": {"1": "a", "2": "href", "3": "img", "4": "src", "5": "alt"}, "12": 1}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | question: "A link goes round whatever people press" |
| 2 (tap_build) | sure | taught | p02: "between the two `a` tags" |
| 3 (tap_build) | sure | taught | title: "words that say where the link goes" |
| 4 (quiz) | sure | taught | p03 title and p04. "Three flowers" follows lesson 24's rule, so the link rule just shown is needed |
| 5 (quiz) | sure | taught | p04: "With an empty alt, nobody could tell where the link goes" |
| 6 (quiz) | sure | taught | 06 p03 |
| 7 (tap_build) | sure | taught | 15 p06 |
| 8 (fill_blank) | sure | taught | title; 14 p04 |
| 9 (fill_blank) | sure | taught | 23 p01; 24 p01 |
| 10 (fill_blank) | sure | taught | 06 p03; 23 p03: img has no closing tag |
| 11 (fill_blank) | sure | taught | p03 finished code |
| 12 (quiz) | sure | taught | p05: the alt "says where the link goes" |

## 29-chapter-quiz-pictures-and-line-breaks
```json
{"1": {"1": "<br>", "2": "<br>"}, "2": 1, "3": {"1": "img", "2": "src"}, "4": {"1": ["\""]}, "5": 2, "6": {"1": "alt"}, "7": {"1": ["alt=\"\""]}, "8": 0, "9": {"1": "width", "2": "height"}, "10": 1, "11": {"1": ["<figcaption>", "Mended in the bike class", "</figcaption>", "</figure>"]}, "12": {"1": "figure", "2": "figcaption"}, "13": {"1": "href", "2": "gallery.html"}, "14": 2}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (fill_blank) | sure | taught | 22 p01 |
| 2 (quiz) | sure | taught | 22 p07: "A `br` has no closing tag" |
| 3 (fill_blank) | sure | taught | 23 p01 |
| 4 (tap_build) | sure | taught | 15 p06 |
| 5 (quiz) | sure | taught | 24 p08: "Ask what the picture is there to tell" |
| 6 (fill_blank) | sure | taught | 24 p01 |
| 7 (tap_build) | sure | taught | 25 p01: decoration has an empty alt. "A row of dots" also describes it, but the title says "only there to look nice" |
| 8 (quiz) | sure | taught | 25 p06: the wavy line |
| 9 (fill_blank) | sure | taught | 26 p09 |
| 10 (quiz) | sure | taught | 26 p01 and p05 |
| 11 (tap_build) | sure | taught | 27 p03; title "then end the figure" |
| 12 (fill_blank) | sure | taught | 27 p01 and p02 |
| 13 (fill_blank) | sure | taught | 28 p09 |
| 14 (quiz) | sure | taught | 27 p03 |

## pool-pictures (pool; only lessons 01 to 29 and the item itself counted)
```json
{"1": 2, "2": {"1": ["Town Library", "<br>", "4 Park Road", "</p>"]}, "3": {"1": "<br>", "2": "<br>"}, "4": 1, "5": 0, "6": {"1": ["<img", "src=", "\"bike.jpg\""]}, "7": {"1": "img", "2": "src", "3": "door.jpg"}, "8": 1, "9": 0, "10": {"1": ["src="], "2": ["alt="]}, "11": {"1": "img", "2": "alt"}, "12": {"1": "The blue door with a round top"}, "13": 2, "14": {"1": ["alt=\"\""], "2": ["alt=\"The blue stage door\""]}, "15": {"1": "src", "2": "alt"}, "16": 1, "17": 2, "18": {"1": ["width=\"240\"", "height=\"120\""]}, "19": {"1": "height", "2": "width"}, "20": 0, "21": 1, "22": {"1": ["<figure>"], "2": ["<figcaption>"], "3": ["</figcaption>"], "4": ["</figure>"]}, "23": {"1": "<figure>", "2": "<figcaption>", "3": "</figcaption>", "4": "</figure>"}, "24": 2}
```
| Card | How sure | How you got there | What told you |
|---|---|---|---|
| 1 (quiz) | sure | taught | 22 p10: "A heading goes round its words, so it has to be closed"; 23 p03: "Like br, an img ... has no closing tag" |
| 2 (tap_build) | sure | taught | 22 p03 and p06; title gives the order |
| 3 (fill_blank) | sure | taught | 22 p04 |
| 4 (quiz) | sure | taught | 22 p01: "It goes round no words, so it has no closing tag" |
| 5 (quiz) | sure | taught | 23 p04: src is the file, "`href` is the attribute that makes links" |
| 6 (tap_build) | sure | taught | 23 p01; title gives the order |
| 7 (fill_blank) | sure | taught | 23 p01; "entrance" and the alt's "blue door" point to door.jpg |
| 8 (quiz) | half sure | worked out | 23 p01: "The img tag puts a picture on a page", so two tags should show it twice. No lesson uses one file twice. The rule that an id is used once (18 p06) could make a learner pick 0 or 2 |
| 9 (quiz) | sure | taught | 24 p08: "Ask what the picture is there to tell" |
| 10 (tap_build) | sure | taught | 23 p01; 24 p01 and p04 |
| 11 (fill_blank) | sure | taught | 23 p01; 24 p01 |
| 12 (multiple_choice) | sure | taught | 24 p08: "People need to know which door to use" |
| 13 (quiz) | sure | taught | 25 p01 and p12 |
| 14 (tap_build) | sure | taught | 25 p07; 24 p08 |
| 15 (fill_blank) | sure | taught | 23 p01; 25 p01 |
| 16 (quiz) | sure | worked out | 25 p03 (a screen reader passes over an empty alt) and 25 p12 ("If something would be lost, write words") |
| 17 (quiz) | sure | taught | 26 p06: "With 240 they are stretched". Taught only in the text after an answer |
| 18 (tap_build) | sure | taught | 26 p09 and p11; title "starting with the size across" |
| 19 (fill_blank) | sure | taught | 26 p09 and p10, plus "taller than it is wide" in the title |
| 20 (quiz) | sure | taught | 26 p05 |
| 21 (quiz) | sure | taught | 27 p02, p03 and p07 |
| 22 (tap_build) | sure | taught | 27 p03 |
| 23 (fill_blank) | sure | taught | 27 p03 and p04 |
| 24 (quiz) | sure | taught | 27 p06: a caption is "text on the page"; 24 p04: alt shows when the picture cannot load |

The two answers I was only half sure of are lesson 24, card 7 and pool card 8. I never failed to understand what a question wanted.
