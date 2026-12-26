All 22 folders are done. Every scored card has an answer that I committed before I opened the next part, and I changed none of them.

- **Nothing came out "not taught".** Every card had words or code I could quote.
- **Process slip:** I opened folder 01 part-12 and folder 02 part-01 in the same step. Part-12 asked nothing, so no answer was affected. After that I opened one part at a time.
- **How sure:** this is how sure a learner would be from the quoted text. I recognise this material, so "How you got there" is better evidence than "How sure".
- **In the tables:** "p-03" means part-03 of the same folder unless another folder is named. "Own question" means the card's own title or question gave the teaching.

## 01-two-notices-in-one-lump
```json
{"1": 0, "2": {"1": ["<p>", "Soup is hot.", "</p>"]}, "3": {"1": "Bread"}, "4": 2, "5": {"1": ["<", "/", "p", ">"]}, "6": {"1": ["<p>"], "2": ["</p>"], "3": ["<p>"], "4": ["</p>"]}, "7": 1, "8": {"1": "p"}, "9": {"1": "<p>", "2": "</p>"}, "10": {"1": "<p>", "2": "</p>", "3": "<p>", "4": "</p>"}, "11": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Own question: "p is short for paragraph" |
| 2 (tap_build_code) | sure | taught | Own title: "the opening tag, your words, then the closing tag, which has a slash" |
| 3 (fill_blank_code) | sure | taught | Own title: "Type Bread between the two tags" |
| 4 (quiz) | sure | taught | Own question: "a slash before the letter"; also `<p>Soup is hot.</p>` in p-03 |
| 5 (tap_build_code) | sure | taught | p-05: "In `</p>` the slash comes right after the first bracket" |
| 6 (tap_build_code) | sure | taught | Own title: "its own pair of tags"; p-03 code |
| 7 (quiz) | sure | taught | p-07: "Each paragraph starts on a new line"; p-03: "not the tags" |
| 8 (fill_blank_code) | sure | taught | p-01: "p is short for paragraph" |
| 9 (fill_blank_code) | sure | taught | p-09 code `<p>...</p>` |
| 10 (fill_blank_code) | sure | taught | p-07 code with two paragraphs |
| 11 (quiz) | sure | taught | p-11: "Joe had pressed Enter between his notices, but they still ran together" |

## 02-what-is-this-page-called
```json
{"7": 2, "8": {"1": "<h1>", "2": "</h1>"}, "11": 0, "12": {"1": "h1"}, "13": {"1": "<h1>", "2": "</h1>"}, "14": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p-01: "shows a main heading large and bold" |
| 8 (multiple_choice_code) | sure | taught | p-01: "`<h1>` and `</h1>` mark the main heading" |
| 11 (quiz) | sure | taught | p-03: "the words that say what the whole page is about" |
| 12 (fill_blank_code) | sure | taught | p-01: `<h1>` marks the main heading |
| 13 (fill_blank_code) | sure | taught | p-05 code `<h1>...</h1>` |
| 14 (quiz) | sure | taught | p-01: "h is short for heading, and 1 means the top one" |

## 03-the-heading-that-would-not-stop
```json
{"7": 1, "8": {"1": "</h1>"}, "11": {"1": "</h1>"}, "12": {"1": "</h1>", "2": "</p>"}, "13": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p-01: "carries on with an element until it finds the closing tag... paragraphs after it become part of the heading" |
| 8 (multiple_choice_code) | sure | taught | p-01: "The slash in `</h1>` ends the heading" |
| 11 (fill_blank_code) | sure | taught | p-03: "same name as the opening tag, with a slash before it" |
| 12 (fill_blank_code) | sure | taught | p-03: "give each opening tag its closing tag" |
| 13 (quiz) | sure | taught | p-01: "If you leave the slash out, you have written another opening tag" |

## 04-which-part-belongs-where
```json
{"7": 0, "8": {"1": "h2", "2": "h2", "3": "h3"}, "11": {"1": "h2", "2": "h3"}, "12": {"1": "<h2>", "2": "</h2>"}, "13": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p-01: "An `<h2>` belongs to the `<h1>`" |
| 8 (multiple_choice_code) | sure | taught | p-01: "`<h2>` names a part of the page, and `<h3>` names a part of that part" |
| 11 (fill_blank_code) | sure | taught | Same words; own title gives the two relations |
| 12 (fill_blank_code) | sure | taught | p-01: "`<h2>` names a part of the page" |
| 13 (quiz) | sure | taught | p-03: "Do not jump from `<h1>` to `<h3>`, or it looks as if a part is missing" |

## 05-the-line-nobody-noticed
```json
{"7": 2, "8": {"1": ["<strong>", "side door", "</strong>"]}, "11": {"1": "strong"}, "12": {"1": "<strong>", "2": "</strong>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p-01: "Only the time is between the `strong` tags"; the rest "stays as it is" |
| 8 (tap_build_code) | sure | taught | p-01: "right round those words" |
| 11 (fill_blank_code) | sure | taught | p-01: strong marks "words... the reader must not miss" |
| 12 (fill_blank_code) | sure | taught | p-01, same words; own title repeats "must not miss" |
| 13 (quiz) | sure | taught | p-03: "The more you mark, the less each one stands out" |

## 06-tags-that-cross-over
```json
{"7": 1, "8": {"1": ["</strong>", "</p>"]}, "11": {"1": "</strong>", "2": "</p>"}, "12": {"1": "<strong>", "2": "</strong>", "3": "</h1>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | p-01: "`strong` closes, then `p` closes"; "sharp" sits between the two |
| 8 (tap_build_code) | sure | taught | Own title: "the inner one before the outer one" |
| 11 (fill_blank_code) | sure | taught | p-03: "the element you opened last is the one you close first" |
| 12 (fill_blank_code) | sure | worked out | Same rule, used on an `h1` for the first time; own title gives the order |
| 13 (quiz) | sure | taught | p-03 rule, and its crossed example `</p></strong>` |

## 07-say-it-out-loud
```json
{"7": 2, "8": {"1": ["<em>", "one", "</em>"]}, "11": {"1": "em"}, "12": {"1": "<em>", "2": "</em>", "3": "</strong>", "4": "</p>"}, "13": {"1": "h2"}, "14": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | p-01: stress "picks the word out from others: one lamp, and not two" |
| 8 (tap_build_code) | sure | taught | p-01: "`<em>` and `</em>` mark a stressed word" |
| 11 (fill_blank_code) | sure | taught | p-01, same words; own title says "Stress the word" |
| 12 (fill_blank_code) | sure | worked out | `em` from p-01; closing order from 06 p-03. First time with three elements |
| 13 (fill_blank_code) | sure | taught | 04 p-01: "`<h2>` names a part of the page" |
| 14 (quiz) | sure | worked out | p-01: "picks the word out from others"; morning against afternoon |

## 08-chapter-quiz-text-on-a-page
```json
{"3": {"1": "h1"}, "4": {"1": "<p>", "2": "</p>"}, "5": 1, "6": {"1": "</h2>", "2": "</p>"}, "7": {"1": "h2", "2": "h3"}, "8": {"1": ["<strong>", "Mondays", "</strong>"]}, "9": 0, "10": {"1": "<em>", "2": "</em>"}, "11": {"1": "</strong>", "2": "</p>"}, "12": 2, "13": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | 04 p-01: "`<h1>` names the whole page" |
| 4 (fill_blank_code) | sure | taught | 01 p-02: "`<p>` is the paragraph tag" |
| 5 (quiz) | sure | taught | 03 p-01: the same slip with `h1` |
| 6 (multiple_choice_code) | sure | taught | 03 p-03: "same name as the opening tag, with a slash" |
| 7 (fill_blank_code) | sure | taught | 04 p-01: the three levels |
| 8 (tap_build_code) | sure | taught | 05 p-01: "must not miss" |
| 9 (quiz) | sure | worked out | 07 p-01: "picks the word out from others" |
| 10 (fill_blank_code) | sure | taught | 07 p-01: `em` marks a stressed word |
| 11 (fill_blank_code) | sure | taught | 06 p-03: last opened, closed first |
| 12 (quiz) | sure | taught | 06 p-03: same rule |
| 13 (quiz) | sure | taught | 01 p-12: "Only the tags make a new paragraph" |

## 09-a-menu-in-one-long-sentence
```json
{"7": 1, "8": {"1": ["<ul>"], "2": ["<li>"], "3": ["</li>"], "4": ["<li>"], "5": ["</li>"], "6": ["<li>"], "7": ["</li>"], "8": ["</ul>"]}, "13": {"1": "ul", "2": "li"}, "14": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "15": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | p-01: "each item on its own line, with a dot in front"; two `li`. "Bread and cheese" could tempt a learner to count three |
| 8 (tap_build_code) | sure | taught | p-01 example list |
| 13 (fill_blank_code) | sure | taught | p-01: `ul` "round a whole list", `li` "round each item" |
| 14 (fill_blank_code) | sure | taught | p-04 finished code |
| 15 (quiz) | sure | taught | p-03: "make a `ul` with an `li` for each" |

## 10-first-this-then-that
```json
{"7": 2, "8": {"1": "<ol>", "2": "</ol>"}, "11": {"1": "ul", "2": "ol"}, "12": {"1": "<ol>", "2": "<li>", "3": "</li>", "4": "</ol>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p-01: "a number in front of each item, starting at 1. You do not type the numbers" |
| 8 (multiple_choice_code) | sure | taught | p-01: `<ol>` goes round "a list whose order matters" |
| 11 (fill_blank_code) | sure | taught | p-03: "its order matters, so use `<ol>`... just as good, use `<ul>`" |
| 12 (fill_blank_code) | sure | taught | p-01: items are `li` "as in a `ul`"; `ol` when order matters |
| 13 (quiz) | sure | worked out | p-03: the "swap two of the items" test |

## 11-the-line-that-is-not-an-item
```json
{"7": 1, "8": {"1": ["<li>", "Fill the bird bath", "</li>"]}, "11": 0, "12": {"1": "h2"}, "13": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "14": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p-01: "In an `ol`, it does not count it either". My answer is option 1, which reads "2" |
| 8 (tap_build_code) | sure | taught | p-01: "there may only be `li` elements" |
| 11 (quiz) | sure | taught | p-03: "Put it above the list" |
| 12 (fill_blank_code) | sure | taught | 04 p-01: "`<h2>` names a part of the page" |
| 13 (fill_blank_code) | sure | taught | 09 p-01; own title says "bulleted" |
| 14 (quiz) | sure | taught | p-01: only `li` directly inside |

## 12-three-kinds-of-soup
```json
{"7": 0, "8": {"1": ["<ul>"], "2": ["</ul>", "</li>"]}, "11": 2, "12": {"1": "<ul>", "2": "</ul>", "3": "</li>"}, "13": {"1": "<li>", "2": "<ul>", "3": "</li>", "4": "</ul>"}, "14": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | p-01: smaller list goes "after the item's words and before the item's `</li>`". Hard to read all on one line |
| 8 (tap_build_code) | sure | taught | Own title: "Close the smaller list before the item" |
| 11 (quiz) | sure | taught | p-03: "it belongs to no item" |
| 12 (fill_blank_code) | sure | taught | p-01 example, same shape |
| 13 (fill_blank_code) | sure | worked out | p-01 example, inside an `ol`. Repeated gap numbers take some care |
| 14 (quiz) | sure | taught | p-01 and p-03: before the item's `</li>` |

## 13-chapter-quiz-lists
```json
{"3": {"1": "h2", "2": "h3"}, "4": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "5": 0, "6": {"1": "<ol>", "2": "</ol>"}, "7": {"1": ["<li>", "Go in by the side door", "</li>"]}, "8": 1, "9": {"1": "</li>", "2": "</ul>"}, "10": 2, "11": {"1": ["<ul>"], "2": ["</ul>", "</li>"]}, "12": {"1": "</li>", "2": "</ul>", "3": "</li>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | 04 p-01: levels |
| 4 (fill_blank_code) | sure | taught | 09 p-01: `ul` when "the order makes no difference" |
| 5 (quiz) | sure | taught | 10 p-01: "a list whose order matters" |
| 6 (fill_blank_code) | sure | taught | 10 p-01: `ol` gives the numbers |
| 7 (tap_build_code) | sure | taught | 11 p-03: "In li tags the line is an item" |
| 8 (quiz) | sure | taught | 11 p-02: "counts only the `li` elements". My answer is option 1, which reads "3" |
| 9 (multiple_choice_code) | sure | taught | 09 p-03: "Close the list after its last item" |
| 10 (quiz) | sure | taught | 09 p-03: "the next paragraph is set in from the left like the items" |
| 11 (tap_build_code) | sure | taught | 12 p-03; own title gives the order |
| 12 (fill_blank_code) | sure | worked out | 12 p-01 example plus last opened, first closed |
| 13 (quiz) | sure | taught | 12 p-07: same comparison with Tea and Mint |

## 14-an-address-nobody-can-press
```json
{"1": 0, "2": {"1": ["<a href=\"https://seedswap.example\">", "Seed swap", "</a>"]}, "3": {"1": ["<a", "href=", "\"https://seedswap.example\"", ">"]}, "4": 2, "5": {"1": ["<a href=\"https://seedswap.example\">"], "2": ["</a>"]}, "6": 1, "7": {"1": ["</a>"]}, "8": {"1": "href"}, "9": {"1": "a", "2": "href"}, "10": {"1": "<p>", "2": "href", "3": "</a>", "4": "</p>"}, "11": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Own question: "The a tag turns words into a link. The address goes inside the opening tag, after href" |
| 2 (tap_build_code) | sure | taught | Own title gives the order |
| 3 (tap_build_code) | sure | taught | Own title gives the order; p-03 code |
| 4 (quiz) | sure | taught | p-03: "The address does not show" |
| 5 (tap_build_code) | sure | taught | p-02: "The `a` tags go round the words" |
| 6 (quiz) | sure | taught | p-02: "`href` says where the link goes" |
| 7 (tap_build_code) | sure | taught | p-06: "The link ends after swap"; `</a>` in its code |
| 8 (fill_blank_code) | sure | taught | p-04: "href is an attribute" |
| 9 (fill_blank_code) | sure | taught | p-01 "The a tag turns words into a link"; p-04 for the attribute |
| 10 (fill_blank_code) | sure | worked out | 01 for `p`, p-04 for href, 06 p-03 for closing order |
| 11 (quiz) | sure | taught | p-04: "First comes its name, href, then an equals sign. Then comes its value" |

## 15-the-link-that-vanished
```json
{"1": 0, "2": {"1": ["\""]}, "3": 0, "4": {"1": ["\""]}, "5": {"1": ["\""], "2": ["\""]}, "6": 2, "7": 2, "8": {"1": ["\""], "2": ["\""], "3": ["\""], "4": ["\""]}, "9": {"1": "a", "2": "href"}, "10": 0, "11": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Own question: "between two quote marks, one at each end" |
| 2 (tap_build_code) | sure | taught | Own title. Only one piece is offered, so there is nothing to choose |
| 3 (quiz) | sure | taught | p-03: "took everything after the first one as part of the address, so none of it showed" |
| 4 (tap_build_code) | sure | taught | Own title. Only one piece is offered here too |
| 5 (tap_build_code) | sure | taught | Own title: "must be the same kind"; the two `"` pieces are the only matching pair |
| 6 (quiz) | sure | taught | p-06: "If it starts with \" and ends with ', the browser goes on looking" |
| 7 (quiz) | sure | taught | p-04: "takes the rest as part of the address" |
| 8 (tap_build_code) | sure | taught | p-05: same kind at both ends |
| 9 (fill_blank_code) | sure | taught | 14 p-10: "a makes the words a link... href holds the address" |
| 10 (quiz) | sure | taught | p-08: "The page stops where the opening tag starts" |
| 11 (quiz) | sure | taught | p-02 and p-05: a mark at each end |

## 16-next-door-on-the-same-site
```json
{"1": 0, "2": {"1": ["<a href=\"garden.html\">", "See the garden", "</a>"]}, "3": 2, "4": {"1": ["<a href=\"", "garden.html", "\">"]}, "5": 0, "6": {"1": ["\""]}, "7": {"1": "workshop.html"}, "8": 1, "9": {"1": "href", "2": "kitchen.html"}, "10": {"1": "a", "2": "href", "3": "index.html"}, "11": 2, "12": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Own question: "the file's name ends in .html" |
| 2 (tap_build_code) | sure | taught | Own title: "put its file name in href" |
| 3 (quiz) | sure | taught | p-03: "looks for garden.html on the same site as the page you are on" |
| 4 (tap_build_code) | sure | taught | p-03: "the file name is enough" |
| 5 (quiz) | sure | taught | p-05: "would look for a whole website called garden.html" |
| 6 (tap_build_code) | sure | taught | 15 p-07: "a double quote mark ends it" |
| 7 (fill_blank_code) | sure | taught | p-03: `<a href="workshop.html">Mend a lamp</a>`; own title lists the files |
| 8 (quiz) | sure | taught | Own question: "usually kept in a file called index.html" |
| 9 (fill_blank_code) | sure | taught | p-01: Alto's kitchen has the soup; file list in own title |
| 10 (fill_blank_code) | sure | taught | p-09: home is `index.html`; `a` and href from 14 |
| 11 (quiz) | sure | worked out | p-06: "`https://` starts the address of a website"; 14 links to the lamp shop that way. `lampshop.example` without https:// is only explained after this card |
| 12 (quiz) | sure | taught | Own question: "whole file name"; p-06 on leaving `https://` out |

## 17-click-here-for-what
```json
{"1": 1, "2": {"1": ["Soup in the kitchen"], "2": ["Bus times"]}, "3": 2, "4": 1, "5": 2, "6": {"1": ["<a href=\"", "garden.html", "\">", "Jobs in the garden", "</a>"]}, "7": 0, "8": {"1": "gallery.html"}, "9": {"1": "a", "2": "href"}, "10": 1, "11": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Own question: "Good link words say where the link goes" |
| 2 (tap_build_code) | sure | taught | Own title; the href values name the places |
| 3 (quiz) | sure | taught | p-02: "tells you what you get, even if you read nothing else" |
| 4 (quiz) | sure | taught | p-02: the same words, "Bus times" |
| 5 (quiz) | sure | taught | p-02: read the link and nothing else |
| 6 (tap_build_code) | sure | taught | 16 p-05 for the opening tag; 15 for matching marks; p-02 for the words |
| 7 (quiz) | sure | worked out | p-03: "did not say which was which" |
| 8 (fill_blank_code) | sure | worked out | p-01: Shard's gallery page, visitors "look at the photographs" idea; 16 p-07: `gallery.html` with the words "photographs" |
| 9 (fill_blank_code) | sure | taught | 14 p-10 |
| 10 (quiz) | sure | taught | p-09: "The words of a link are a promise, and the file in href keeps it" |
| 11 (quiz) | sure | taught | p-01: words say where the link goes |

## 18-which-part-do-you-mean
```json
{"1": 0, "2": {"1": ["<h2", "id=\"soup\"", ">"]}, "3": 1, "4": {"1": ["id=\"lamp-kit\""], "2": ["id=\"bike-kit\""]}, "5": 2, "6": 0, "7": {"1": ["\""]}, "8": {"1": "id"}, "9": {"1": "h3"}, "10": {"1": "id", "2": "show"}, "11": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Own question: "The attribute id gives it one" |
| 2 (tap_build_code) | sure | taught | Own title gives the order |
| 3 (quiz) | sure | taught | p-03: "The page shows the heading, and not its name" |
| 4 (tap_build_code) | sure | taught | Own title: "no spaces, so its words are joined with a hyphen" |
| 5 (quiz) | sure | taught | p-02: "The name is the value of `id`" |
| 6 (quiz) | sure | taught | p-06: "If two parts share one, a link goes to the first" |
| 7 (tap_build_code) | sure | taught | 15 p-07: a double mark ends what a double mark started |
| 8 (fill_blank_code) | sure | taught | p-01: "The attribute id gives it one" |
| 9 (fill_blank_code) | sure | taught | 04 p-01: `<h3>` is "a part of that part"; same garden example |
| 10 (fill_blank_code) | sure | taught | Own title: "named show, about the photographs"; the paragraph says photographs |
| 11 (quiz) | sure | taught | p-02 and p-09: only `id` names a heading; href is for a link |

## 19-straight-to-the-soup
```json
{"1": 0, "2": {"1": ["<a href=\"", "#", "soup", "\">"]}, "3": 1, "4": {"1": ["\"#flatbread\""], "2": ["\"flatbread\""]}, "5": 2, "6": {"1": ["\""]}, "7": {"1": "#rain"}, "8": 0, "9": {"1": "opening-times"}, "10": {"1": "a", "2": "href"}, "11": 2, "12": {"1": "href", "2": "#jobs", "3": "id"}, "13": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Own question: "the sign # means a part of this page, and the part's id comes after it" |
| 2 (tap_build_code) | sure | taught | Own title gives the order |
| 3 (quiz) | sure | taught | p-03: "The # goes only in the link" |
| 4 (tap_build_code) | sure | taught | Own title: "# and the name in the link, and only the name in the heading" |
| 5 (quiz) | sure | taught | p-05: "pressing the link leaves you where you are" |
| 6 (tap_build_code) | sure | taught | 15 p-07 |
| 7 (fill_blank_code) | sure | taught | p-02: "`#soup` asks for the part of this page whose `id` is `soup`" |
| 8 (quiz) | sure | taught | p-01: # means a part of this page |
| 9 (fill_blank_code) | sure | taught | p-04: the link looks for an `id` "that is the same" |
| 10 (fill_blank_code) | sure | taught | 14 p-10 |
| 11 (quiz) | sure | taught | 17 p-01: words say where the link goes |
| 12 (fill_blank_code) | sure | taught | p-05 code; 18 p-09 for `id` |
| 13 (quiz) | sure | taught | p-08: "letter for letter, capitals too" |

## 20-one-menu-for-the-whole-site
```json
{"1": 2, "2": {"1": ["<li>", "<a href=\"kitchen.html\">", "Kitchen", "</a>", "</li>"]}, "3": {"1": ["<ul>"], "2": ["</ul>"]}, "4": 1, "5": {"1": ["\""]}, "6": 0, "7": {"1": ["<li>"], "2": ["</li>"]}, "8": {"1": "workshop.html", "2": "gallery.html"}, "9": {"1": "href", "2": "index.html"}, "10": {"1": "</a>", "2": "</li>", "3": "</ul>"}, "11": {"1": "<li>", "2": "a", "3": "href", "4": "gallery.html", "5": "</a>", "6": "</li>"}, "12": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Own question: "Each link goes inside an item of its own" |
| 2 (tap_build_code) | sure | taught | p-02: `<li><a href="kitchen.html">Kitchen</a></li>` |
| 3 (tap_build_code) | sure | taught | 09 p-01: "`<ul>` and `</ul>` go round a whole list" |
| 4 (quiz) | sure | taught | p-03: "The link was opened last, so it is closed first" |
| 5 (tap_build_code) | sure | taught | 15 p-07 |
| 6 (quiz) | sure | taught | 17 p-12: "a name for the browser, not for people" |
| 7 (tap_build_code) | sure | taught | p-02: "Only `li` may stand directly in a list" |
| 8 (fill_blank_code) | sure | taught | Own title lists the files; 16 p-03 |
| 9 (fill_blank_code) | sure | taught | 16 p-09: home is `index.html` |
| 10 (fill_blank_code) | sure | taught | 06 p-03: last opened, first closed; p-02 and p-04 code |
| 11 (fill_blank_code) | sure | worked out | p-02 code. Six gaps, some with brackets given and some not, so the shape needs care |
| 12 (quiz) | sure | taught | p-02; 17 p-11: words and page must match |

## 21-chapter-quiz-links
```json
{"1": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "2": {"1": ["<li>", "<a href=\"kitchen.html\">", "Kitchen", "</a>", "</li>"]}, "3": 1, "4": {"1": "a", "2": "href"}, "5": 2, "6": {"1": ["\""], "2": ["\""]}, "7": {"1": "href", "2": "workshop.html"}, "8": 0, "9": 1, "10": {"1": "id"}, "11": {"1": "#seed-day"}, "12": 2, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (fill_blank_code) | sure | taught | 20 p-04 and p-08 code; own title "in any order" points to `ul` |
| 2 (tap_build_code) | sure | taught | 20 p-03 code |
| 3 (quiz) | sure | taught | 20 p-02: only `li` directly in a list |
| 4 (fill_blank_code) | sure | taught | 14 p-10 |
| 5 (quiz) | sure | taught | 15 p-04: the same case |
| 6 (tap_build_code) | sure | taught | 15 p-06: "Both ends have the same mark" |
| 7 (fill_blank_code) | sure | taught | Own title: "mended in the workshop"; 16 p-10 |
| 8 (quiz) | sure | taught | Own question: "whole file name"; 16 p-06 on `https://` |
| 9 (quiz) | sure | taught | 17 p-01 and p-05 |
| 10 (fill_blank_code) | sure | taught | 18 p-01 |
| 11 (fill_blank_code) | sure | taught | 19 p-08: # and the id |
| 12 (quiz) | sure | taught | 18 p-07: "Give each part a name of its own" |
| 13 (quiz) | sure | taught | 19 p-09: "`#` leads to a part of the page you are on" |

## pool-links (pool: only lesson folders and the item itself counted)
```json
{"1": 0, "2": {"1": ["<a href=\"https://weather.example\">", "the forecast", "</a>"]}, "3": {"1": "a", "2": "href"}, "4": 2, "5": 1, "6": {"1": ["\""]}, "7": {"1": "\""}, "8": 2, "9": 1, "10": {"1": ["<a href=\"", "concerts.html", "\">"]}, "11": {"1": "href", "2": "index.html"}, "12": 0, "13": 1, "14": {"1": ["Our next concerts"], "2": ["Join the choir"]}, "15": {"1": "Map of the museum"}, "16": 2, "17": 1, "18": {"1": ["<h2", "id=\"late-opening\"", ">"]}, "19": {"1": "id", "2": "rye"}, "20": 2, "21": 0, "22": {"1": ["\"#tickets\""]}, "23": {"1": "#young-swimmers"}, "24": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | 14 p-02: `a` round the words, `href` says where; 20 p-02: "`href` works on `a`"; 20 p-13: an `a` with no `href` leads nowhere |
| 2 (tap_build_code) | sure | taught | 14 p-06 code; 14 p-12: with `<a=` "the name `href` is missing" |
| 3 (fill_blank_code) | sure | taught | 14 p-10 |
| 4 (quiz) | sure | taught | 14 p-06: "The link ends after swap, so the rest of the sentence is plain" |
| 5 (quiz) | sure | taught | 15 p-04: same case |
| 6 (tap_build_code) | sure | taught | 15 p-07; 16 p-07 says a file name needs both marks |
| 7 (multiple_choice_code) | sure | taught | 15 p-07: "a double quote mark ends it. The `>` comes after that" |
| 8 (quiz) | sure | taught | 15 p-06 for mixed marks; 15 p-12 for a missing first mark |
| 9 (quiz) | sure | taught | 16 p-13: "the browser needs the whole name" |
| 10 (tap_build_code) | sure | taught | 16 p-05: same build |
| 11 (fill_blank_code) | sure | taught | 16 p-08: home page "usually kept in a file called index.html". "Back to the start" is new wording, but the title says home page |
| 12 (quiz) | sure | taught | 16 p-04: a file name is looked for on the same site |
| 13 (quiz) | sure | taught | 17 p-06: "still makes sense when you read the link alone" |
| 14 (tap_build_code) | sure | taught | 17 p-03: same task |
| 15 (multiple_choice_code) | sure | taught | 17 p-12: file name is "for the browser, not for people" |
| 16 (quiz) | sure | taught | 17 p-09 and p-11: words are a promise |
| 17 (quiz) | sure | taught | 18 p-12: "Only `id` gives a part its name... `href`... does nothing on a heading" |
| 18 (tap_build_code) | sure | taught | 18 p-03 code; 18 p-12 rules out `href` |
| 19 (fill_blank_code) | sure | taught | 18 p-11: `id` and a name that matches "letter for letter"; 19 p-03: no # in the id |
| 20 (quiz) | sure | taught | 18 p-06: "Use a name only once on a page" |
| 21 (quiz) | sure | taught | 19 p-14: without `#` "looks for another page"; 19 p-04: text between the tags is not a name |
| 22 (tap_build_code) | sure | taught | 19 p-08: # and the id, letter for letter |
| 23 (fill_blank_code) | sure | taught | 19 p-08 |
| 24 (quiz) | sure | taught | 19 p-04: "With `#` in the `id` too, the two no longer match" |

## Doubts about the questions
- **15 cards 2 and 4:** one piece for one gap, so any learner gets them right. They show nothing about whether the quote-mark rule was understood.
- **14 card 1, 15 card 1, 16 card 1, 17 card 1, 18 card 1, 19 card 1:** two options, with the rule stated in the question. They teach more than they test.
- **I had no trouble telling what any question wanted**, and no card had two answers that both looked right from what was taught.
