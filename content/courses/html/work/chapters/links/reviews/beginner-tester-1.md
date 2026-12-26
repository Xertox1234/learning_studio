All 22 folders are read and every scored card is answered. Each answer was written down before I opened the next part. Nothing came out as "not taught".

**Two notes on method**
- I opened lesson 1 part 12 and lesson 2 part 1 in the same step, which broke the one-at-a-time rule. Lesson 1 part 12 only held an answer I had already committed to, so nothing was revealed early.
- "L4 p1" means lesson 4, part 1. "Title" means the card's own title or question.

**Cards with a doubt**
- **Pool card 7:** two answers looked right from what was taught.
- **Lesson 16 cards 9 and 10, and lesson 21 card 7:** the file name has to be remembered from an earlier card.

## 01-two-notices-in-one-lump
```json
{"1": 0, "2": {"1": ["<p>", "Soup is hot.", "</p>"]}, "3": {"1": "Bread"}, "4": 2, "5": {"1": ["<", "/", "p", ">"]}, "6": {"1": ["<p>"], "2": ["</p>"], "3": ["<p>"], "4": ["</p>"]}, "7": 1, "8": {"1": "p"}, "9": {"1": "<p>", "2": "</p>"}, "10": {"1": "<p>", "2": "</p>", "3": "<p>", "4": "</p>"}, "11": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Title: "p is short for paragraph" |
| 2 (tap_build_code) | sure | taught | Title: "the opening tag, your words, then the closing tag, which has a slash" |
| 3 (fill_blank_code) | sure | taught | Title: "Type Bread between the two tags" |
| 4 (quiz) | sure | taught | Title: "The closing tag has a slash before the letter" |
| 5 (tap_build_code) | sure | taught | p5: "In `</p>` the slash comes right after the first bracket" |
| 6 (tap_build_code) | sure | taught | Title: "Give each one its own pair of tags"; p3 example |
| 7 (quiz) | sure | taught | p7: "Each paragraph starts on a new line"; p3: "The page shows your words, and not the tags" |
| 8 (fill_blank_code) | sure | taught | p1: "p is short for paragraph" |
| 9 (fill_blank_code) | sure | taught | p3: `<p>Soup is hot.</p>` |
| 10 (fill_blank_code) | sure | taught | p7: two paragraphs, each with its own pair |
| 11 (quiz) | sure | taught | p11: "Joe had pressed Enter between his notices, but they still ran together" |

## 02-what-is-this-page-called
```json
{"7": 2, "8": {"1": "<h1>", "2": "</h1>"}, "11": 0, "12": {"1": "h1"}, "13": {"1": "<h1>", "2": "</h1>"}, "14": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "The browser shows a main heading large and bold" |
| 8 (multiple_choice_code) | sure | taught | p1: "`<h1>` and `</h1>` mark the main heading of a page" |
| 11 (quiz) | sure | taught | p3: "the words that say what the whole page is about" |
| 12 (fill_blank_code) | sure | taught | p1, same words as card 8 |
| 13 (fill_blank_code) | sure | taught | p1 and p3: `<h1>Maple Yard Gallery</h1>` |
| 14 (quiz) | sure | taught | p1: "The h is short for heading, and 1 means the top one" |

## 03-the-heading-that-would-not-stop
```json
{"7": 1, "8": {"1": "</h1>"}, "11": {"1": "</h1>"}, "12": {"1": "</h1>", "2": "</p>"}, "13": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "the paragraphs after it become part of the heading" |
| 8 (multiple_choice_code) | sure | taught | p1: "The slash in `</h1>` ends the heading" |
| 11 (fill_blank_code) | sure | taught | p3: "The closing tag has the same name as the opening tag, with a slash before it" |
| 12 (fill_blank_code) | sure | taught | p3: "give each opening tag its closing tag" |
| 13 (quiz) | sure | taught | p1: "If you leave the slash out, you have written another opening tag" |

## 04-which-part-belongs-where
```json
{"7": 0, "8": {"1": "h2", "2": "h2", "3": "h3"}, "11": {"1": "h2", "2": "h3"}, "12": {"1": "<h2>", "2": "</h2>"}, "13": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "An `<h2>` belongs to the `<h1>`" |
| 8 (multiple_choice_code) | sure | taught | p1: "`<h2>` names a part of the page, and `<h3>` names a part of that part" |
| 11 (fill_blank_code) | sure | taught | p1, same words |
| 12 (fill_blank_code) | sure | taught | p1, same words |
| 13 (quiz) | sure | taught | p3: "Do not jump from `<h1>` to `<h3>`, or it looks as if a part is missing" |

## 05-the-line-nobody-noticed
```json
{"7": 2, "8": {"1": ["<strong>", "side door", "</strong>"]}, "11": {"1": "strong"}, "12": {"1": "<strong>", "2": "</strong>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "Only the time is between the `strong` tags"; "the rest of the sentence stays as it is" |
| 8 (tap_build_code) | sure | taught | p1: "They go inside the paragraph, right round those words" |
| 11 (fill_blank_code) | sure | taught | p1: "mark the words in a sentence that the reader must not miss" |
| 12 (fill_blank_code) | sure | taught | p1, same words |
| 13 (quiz) | sure | taught | p3: "The more you mark, the less each one stands out" |

## 06-tags-that-cross-over
```json
{"7": 1, "8": {"1": ["</strong>", "</p>"]}, "11": {"1": "</strong>", "2": "</p>"}, "12": {"1": "<strong>", "2": "</strong>", "3": "</h1>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | p1: "`strong` closes, then `p` closes", and L3 p1: the browser carries on "until it finds the closing tag". "Still open" is used on p1 |
| 8 (tap_build_code) | sure | taught | Title: "the inner one before the outer one" |
| 11 (fill_blank_code) | sure | taught | p3: "the element you opened last is the one you close first" |
| 12 (fill_blank_code) | sure | taught | p3, same words; the title gives the order |
| 13 (quiz) | sure | taught | p3: "`p` closes before the `strong` inside it" is the mistake |

## 07-say-it-out-loud
```json
{"7": 2, "8": {"1": ["<em>", "one", "</em>"]}, "11": {"1": "em"}, "12": {"1": "<em>", "2": "</em>", "3": "</strong>", "4": "</p>"}, "13": {"1": "h2"}, "14": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "it picks the word out from others: one lamp, and not two" |
| 8 (tap_build_code) | sure | taught | p1: "`<em>` and `</em>` mark a stressed word" |
| 11 (fill_blank_code) | sure | taught | p1: the "We do have soup" example |
| 12 (fill_blank_code) | sure | worked out | p1 for `em`, plus L6 p3 "opened last ... close first". Three levels deep had not been shown, but the rule reaches it |
| 13 (fill_blank_code) | sure | taught | L4 p1: "`<h2>` names a part of the page" |
| 14 (quiz) | sure | taught | p1: "it picks the word out from others" (morning, not afternoon) |

## 08-chapter-quiz-text-on-a-page
```json
{"3": {"1": "h1"}, "4": {"1": "<p>", "2": "</p>"}, "5": 1, "6": {"1": "</h2>", "2": "</p>"}, "7": {"1": "h2", "2": "h3"}, "8": {"1": ["<strong>", "Mondays", "</strong>"]}, "9": 0, "10": {"1": "<em>", "2": "</em>"}, "11": {"1": "</strong>", "2": "</p>"}, "12": 2, "13": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | L2 p3: "use one `<h1>`, for the words that say what the whole page is about" |
| 4 (fill_blank_code) | sure | taught | L1 p3 |
| 5 (quiz) | sure | taught | L3 p1: the same slip, shown with `h1` |
| 6 (multiple_choice_code) | sure | taught | L3 p3: "The closing tag has the same name as the opening tag" |
| 7 (fill_blank_code) | sure | taught | L4 p1 |
| 8 (tap_build_code) | sure | taught | L5 p1 |
| 9 (quiz) | sure | taught | L7 p1: "picks the word out from others" |
| 10 (fill_blank_code) | sure | taught | L7 p1 and p4 |
| 11 (fill_blank_code) | sure | taught | L6 p3 |
| 12 (quiz) | sure | taught | L6 p3 and p5 (`</strong></h1>`) |
| 13 (quiz) | sure | taught | L1 p12: "Only the tags make a new paragraph" |

## 09-a-menu-in-one-long-sentence
```json
{"7": 1, "8": {"1": ["<ul>"], "2": ["<li>"], "3": ["</li>"], "4": ["<li>"], "5": ["</li>"], "6": ["<li>"], "7": ["</li>"], "8": ["</ul>"]}, "13": {"1": "ul", "2": "li"}, "14": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "15": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "The browser puts each item on its own line, with a dot in front of it" |
| 8 (tap_build_code) | sure | taught | p1: the bike class example |
| 13 (fill_blank_code) | sure | taught | p1: `<ul>` goes round a whole list, `<li>` round each item |
| 14 (fill_blank_code) | sure | taught | p1, same words |
| 15 (quiz) | sure | taught | p3: "make a `ul` with an `li` for each" |

## 10-first-this-then-that
```json
{"7": 2, "8": {"1": "<ol>", "2": "</ol>"}, "11": {"1": "ul", "2": "ol"}, "12": {"1": "<ol>", "2": "<li>", "3": "</li>", "4": "</ol>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "The browser puts a number in front of each item, starting at 1" |
| 8 (multiple_choice_code) | sure | taught | p1: "`<ol>` and `</ol>` go round a list whose order matters" |
| 11 (fill_blank_code) | sure | taught | p3: the swap test |
| 12 (fill_blank_code) | sure | taught | p1: "Its items are `li` elements, as in a `ul`" |
| 13 (quiz) | sure | taught | p3: the swap test |

## 11-the-line-that-is-not-an-item
```json
{"7": 1, "8": {"1": ["<li>", "Fill the bird bath", "</li>"]}, "11": 0, "12": {"1": "h2"}, "13": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "14": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "In an `ol`, it does not count it either" |
| 8 (tap_build_code) | sure | taught | p1: "there may only be `li` elements" |
| 11 (quiz) | sure | taught | p3: "Put it above the list, before `<ul>` or `<ol>`" |
| 12 (fill_blank_code) | sure | taught | L4 p1: "`<h2>` names a part of the page" |
| 13 (fill_blank_code) | sure | taught | L9 p1 |
| 14 (quiz) | sure | taught | p1: "there may only be `li` elements" |

## 12-three-kinds-of-soup
```json
{"7": 0, "8": {"1": ["<ul>"], "2": ["</ul>", "</li>"]}, "11": 2, "12": {"1": "<ul>", "2": "</ul>", "3": "</li>"}, "13": {"1": "<li>", "2": "<ul>", "3": "</li>", "4": "</ul>"}, "14": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "It goes after the item's words and before the item's `</li>`" |
| 8 (tap_build_code) | sure | taught | Title: "Close the smaller list before the item" |
| 11 (quiz) | sure | taught | p3: "In `<li>Soup</li><ul>` the item ends before the smaller list starts" |
| 12 (fill_blank_code) | sure | taught | p1: the Tools example |
| 13 (fill_blank_code) | sure | taught | p1: the Tools example. It takes some tracking because gaps repeat |
| 14 (quiz) | sure | taught | p1 and p3 |

## 13-chapter-quiz-lists
```json
{"3": {"1": "h2", "2": "h3"}, "4": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "5": 0, "6": {"1": "<ol>", "2": "</ol>"}, "7": {"1": ["<li>", "Go in by the side door", "</li>"]}, "8": 1, "9": {"1": "</li>", "2": "</ul>"}, "10": 2, "11": {"1": ["<ul>"], "2": ["</ul>", "</li>"]}, "12": {"1": "</li>", "2": "</ul>", "3": "</li>"}, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | L4 p1 |
| 4 (fill_blank_code) | sure | taught | L9 p1 and L10 p3 |
| 5 (quiz) | sure | taught | L10 p3: the swap test |
| 6 (fill_blank_code) | sure | taught | L10 p1 |
| 7 (tap_build_code) | sure | taught | L11 p1 and p3 |
| 8 (quiz) | sure | taught | L11 p1 and p2 |
| 9 (multiple_choice_code) | sure | taught | L9 p3: "Close the list after its last item" |
| 10 (quiz) | sure | taught | L9 p3: "the next paragraph is set in from the left like the items" |
| 11 (tap_build_code) | sure | taught | L12 p1; the title gives the order |
| 12 (fill_blank_code) | sure | taught | L12 p1: the Tools example; L6 p3 for the order |
| 13 (quiz) | sure | taught | L12 p1 and p3 |

## 14-an-address-nobody-can-press
```json
{"1": 0, "2": {"1": ["<a href=\"https://seedswap.example\">", "Seed swap", "</a>"]}, "3": {"1": ["<a", "href=", "\"https://seedswap.example\"", ">"]}, "4": 2, "5": {"1": ["<a href=\"https://seedswap.example\">"], "2": ["</a>"]}, "6": 1, "7": {"1": ["</a>"]}, "8": {"1": "href"}, "9": {"1": "a", "2": "href"}, "10": {"1": "<p>", "2": "href", "3": "</a>", "4": "</p>"}, "11": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Title: "The address goes inside the opening tag, after href" |
| 2 (tap_build_code) | sure | taught | Title gives the order |
| 3 (tap_build_code) | sure | taught | Title gives the order, step by step |
| 4 (quiz) | sure | taught | p3: "The address does not show" |
| 5 (tap_build_code) | sure | taught | p2: "The `a` tags go round the words, and `href` says where the link goes" |
| 6 (quiz) | sure | taught | p2, same words |
| 7 (tap_build_code) | sure | taught | p3 example; closing tags have a slash (L1) |
| 8 (fill_blank_code) | sure | taught | p4: "href is an attribute" |
| 9 (fill_blank_code) | sure | taught | p1: "The a tag turns words into a link"; p4 |
| 10 (fill_blank_code) | sure | taught | p6 example; L6 p3 for the closing order |
| 11 (quiz) | sure | taught | p4: "It has a name, an equals sign and a value in quote marks" |

## 15-the-link-that-vanished
```json
{"1": 0, "2": {"1": ["\""]}, "3": 0, "4": {"1": ["\""], "2": ["\""]}, "5": 2, "6": {"1": ["\""]}, "7": 2, "8": {"1": ["\""], "2": ["\""], "3": ["\""], "4": ["\""]}, "9": {"1": "a", "2": "href"}, "10": 0, "11": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Title: "between two quote marks, one at each end" |
| 2 (tap_build_code) | sure | taught | Title says it, and there is only one piece |
| 3 (quiz) | sure | taught | p3: "the browser took everything after the first one as part of the address, so none of it showed" |
| 4 (tap_build_code) | sure | taught | Title: "must be the same kind". Only `"` has two pieces |
| 5 (quiz) | sure | taught | p5: "Both ends have the same mark" |
| 6 (tap_build_code) | sure | taught | p5; the mark at the end is `"` |
| 7 (quiz) | sure | taught | p3 and p4 |
| 8 (tap_build_code) | sure | taught | p5. Only `"` has enough pieces |
| 9 (fill_blank_code) | sure | taught | L14 p1 and p10 |
| 10 (quiz) | sure | taught | p8: "The page stops where the opening tag starts" |
| 11 (quiz) | sure | taught | p2: "The first quote mark says where the address starts, and the second says where it ends" |

## 16-next-door-on-the-same-site
```json
{"1": 0, "2": {"1": ["<a href=\"garden.html\">", "See the garden", "</a>"]}, "3": 2, "4": {"1": ["<a href=\"", "garden.html", "\">"]}, "5": 0, "6": {"1": ["\""]}, "7": {"1": "workshop.html"}, "8": 1, "9": {"1": "href", "2": "kitchen.html"}, "10": {"1": "a", "2": "href", "3": "index.html"}, "11": 2, "12": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Title: "the file's name ends in .html" |
| 2 (tap_build_code) | sure | taught | Title: "put its file name in href" |
| 3 (quiz) | sure | taught | p3: "The browser looks for garden.html on the same site as the page you are on" |
| 4 (tap_build_code) | sure | taught | p3: "the file name is enough" |
| 5 (quiz) | sure | taught | p5: "With https:// in front, the browser would look for a whole website called garden.html" |
| 6 (tap_build_code) | sure | taught | L15 p5 |
| 7 (fill_blank_code) | sure | taught | Title lists the files; p3 has `<a href="workshop.html">Mend a lamp</a>` |
| 8 (quiz) | sure | taught | Title: "usually kept in a file called index.html" |
| 9 (fill_blank_code) | sure | taught | `kitchen.html` is in card 7's list (p7) and in p6. This card does not repeat it, so I had to remember it |
| 10 (fill_blank_code) | sure | taught | p8: "usually kept in a file called index.html". Also from memory |
| 11 (quiz) | sure | taught | p6: "`https://` starts the address of a website" |
| 12 (quiz) | sure | taught | p8: "must match the file's name letter for letter, with .html at the end" |

## 17-click-here-for-what
```json
{"1": 1, "2": {"1": ["Soup in the kitchen"], "2": ["Bus times"]}, "3": 2, "4": 1, "5": 2, "6": {"1": ["<a href=\"", "garden.html", "\">", "Jobs in the garden", "</a>"]}, "7": 0, "8": {"1": "gallery.html"}, "9": {"1": "a", "2": "href"}, "10": 1, "11": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Title: "Good link words say where the link goes" |
| 2 (tap_build_code) | sure | taught | Title, plus the two `href` values |
| 3 (quiz) | sure | taught | p2: "tells you what you get, even if you read nothing else" |
| 4 (quiz) | sure | taught | p1 and p2: Bus times says where the link goes |
| 5 (quiz) | sure | taught | p1: "Good link words say where the link goes" |
| 6 (tap_build_code) | sure | taught | L16 p5 for the tag, p1 for the words, L15 p5 for the matching mark |
| 7 (quiz) | sure | worked out | p1: "say where the link goes". Two links with the same words was a new case |
| 8 (fill_blank_code) | sure | taught | Title lists the files; L16 p7 links `gallery.html` to "photographs" |
| 9 (fill_blank_code) | sure | taught | L14 p1 and p10 |
| 10 (quiz) | sure | taught | p9: "The words of a link are a promise, and the file in href keeps it" |
| 11 (quiz) | sure | taught | p1 and p5 |

## 18-which-part-do-you-mean
```json
{"1": 0, "2": {"1": ["<h2", "id=\"soup\"", ">"]}, "3": 1, "4": {"1": ["id=\"lamp-kit\""], "2": ["id=\"bike-kit\""]}, "5": 2, "6": 0, "7": {"1": ["\""]}, "8": {"1": "id"}, "9": {"1": "h3"}, "10": {"1": "id", "2": "show"}, "11": 2}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Title: "The attribute id gives it one" |
| 2 (tap_build_code) | sure | taught | Title gives the order |
| 3 (quiz) | sure | taught | p3: "The page shows the heading, and not its name" |
| 4 (tap_build_code) | sure | taught | Title: "An id has no spaces, so its words are joined with a hyphen" |
| 5 (quiz) | sure | taught | p2: "The name is the value of `id`" |
| 6 (quiz) | sure | taught | p5: "If two parts share one, a link goes to the first" |
| 7 (tap_build_code) | sure | taught | L15 p5; the first mark is `"` |
| 8 (fill_blank_code) | sure | taught | p1: "The attribute id gives it one" |
| 9 (fill_blank_code) | sure | taught | L4 p1; "one level down" is in the title |
| 10 (fill_blank_code) | sure | taught | p1; the title says show is about the photographs |
| 11 (quiz) | sure | taught | p2 and p9: "href would be for a link" |

## 19-straight-to-the-soup
```json
{"1": 0, "2": {"1": ["<a href=\"", "#", "soup", "\">"]}, "3": 1, "4": {"1": ["\"#flatbread\""], "2": ["\"flatbread\""]}, "5": 2, "6": {"1": ["\""]}, "7": {"1": "#rain"}, "8": 0, "9": {"1": "opening-times"}, "10": {"1": "a", "2": "href"}, "11": 2, "12": {"1": "href", "2": "#jobs", "3": "id"}, "13": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Title: "the sign # means a part of this page, and the part's id comes after it" |
| 2 (tap_build_code) | sure | taught | Title gives the order |
| 3 (quiz) | sure | taught | p3: "The # goes only in the link" |
| 4 (tap_build_code) | sure | taught | Title says which goes where |
| 5 (quiz) | sure | taught | p5: "pressing the link leaves you where you are" |
| 6 (tap_build_code) | sure | taught | L15 p5 |
| 7 (fill_blank_code) | sure | taught | p1 and p3 |
| 8 (quiz) | sure | taught | p1: "# means a part of this page" |
| 9 (fill_blank_code) | sure | taught | p3: "The id is soup, with no #" |
| 10 (fill_blank_code) | sure | taught | L14 p1 and p10 |
| 11 (quiz) | sure | taught | L17 p1: "Good link words say where the link goes" |
| 12 (fill_blank_code) | sure | taught | p3 and p8 |
| 13 (quiz) | sure | taught | p8: "letter for letter, capitals too" |

## 20-one-menu-for-the-whole-site
```json
{"1": 2, "2": {"1": ["<li>", "<a href=\"kitchen.html\">", "Kitchen", "</a>", "</li>"]}, "3": {"1": ["<ul>"], "2": ["</ul>"]}, "4": 1, "5": {"1": ["\""]}, "6": 0, "7": {"1": ["<li>"], "2": ["</li>"]}, "8": {"1": "workshop.html", "2": "gallery.html"}, "9": {"1": "href", "2": "index.html"}, "10": {"1": "</a>", "2": "</li>", "3": "</ul>"}, "11": {"1": "<li>", "2": "a", "3": "href", "4": "gallery.html", "5": "</a>", "6": "</li>"}, "12": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Title: "Each link goes inside an item of its own" |
| 2 (tap_build_code) | sure | taught | Title gives the order |
| 3 (tap_build_code) | sure | taught | L9 p1: "`<ul>` and `</ul>` go round a whole list" |
| 4 (quiz) | sure | taught | p3: "The link was opened last, so it is closed first" |
| 5 (tap_build_code) | sure | taught | L15 p5 |
| 6 (quiz) | sure | taught | L17 p1 and p12 |
| 7 (tap_build_code) | sure | taught | p2: "Only `li` may stand directly in a list" |
| 8 (fill_blank_code) | sure | taught | L16 p7 and L17 p8: the list of files. `workshop.html` is also in p3; `gallery.html` had to be remembered |
| 9 (fill_blank_code) | sure | taught | L16 p8; p5 shows the same line in full |
| 10 (fill_blank_code) | sure | taught | Title gives the order |
| 11 (fill_blank_code) | sure | taught | The line above it is the pattern; the file name is in p9 |
| 12 (quiz) | sure | taught | L14 p6: `<a>` "has no address in it, so the words would have stayed plain"; L17 p9 |

## 21-chapter-quiz-links
```json
{"1": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "2": {"1": ["<li>", "<a href=\"kitchen.html\">", "Kitchen", "</a>", "</li>"]}, "3": 1, "4": {"1": "a", "2": "href"}, "5": 2, "6": {"1": ["\""], "2": ["\""]}, "7": {"1": "href", "2": "workshop.html"}, "8": 0, "9": 1, "10": {"1": "id"}, "11": {"1": "#seed-day"}, "12": 2, "13": 0}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (fill_blank_code) | sure | taught | L20 p4 and p8: every menu shown was a `ul` |
| 2 (tap_build_code) | sure | taught | L20 p3 |
| 3 (quiz) | sure | taught | L20 p1 and p2 |
| 4 (fill_blank_code) | sure | taught | L14 p1 and p10 |
| 5 (quiz) | sure | taught | L15 p3 and p4 |
| 6 (tap_build_code) | sure | taught | L15 p5 |
| 7 (fill_blank_code) | sure | taught | L16 p7 and p8. The file name is not shown on this card; it had last appeared in this quiz's card 3 |
| 8 (quiz) | sure | taught | L16 p5, p6 and p13 |
| 9 (quiz) | sure | taught | L17 p1 |
| 10 (fill_blank_code) | sure | taught | L18 p1 and p9 |
| 11 (fill_blank_code) | sure | taught | L19 p1 and p3 |
| 12 (quiz) | sure | taught | L18 p7: "Give each part a name of its own" |
| 13 (quiz) | sure | taught | L19 p9: "`#` leads to a part of the page you are on" |

## pool-links (pool)
Only the lesson folders and the item itself were counted here.
```json
{"1": 0, "2": {"1": ["<a href=\"https://weather.example\">", "the forecast", "</a>"]}, "3": {"1": "a", "2": "href"}, "4": 2, "5": 1, "6": {"1": ["\""]}, "7": {"1": "\"", "2": "\""}, "8": 2, "9": 1, "10": {"1": ["<a href=\"", "concerts.html", "\">"]}, "11": {"1": "href", "2": "index.html"}, "12": 0, "13": 1, "14": {"1": ["Our next concerts"], "2": ["Join the choir"]}, "15": {"1": "Map of the museum"}, "16": 2, "17": 1, "18": {"1": ["<h2", "id=\"late-opening\"", ">"]}, "19": {"1": "id", "2": "rye"}, "20": 2, "21": 0, "22": {"1": ["\"#tickets\""]}, "23": {"1": "#young-swimmers"}, "24": 1}
```
| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | L14 p1; p6 on `<a>` with no address. `href` on a `p` is not covered by name, but "The a tag turns words into a link" rules it out |
| 2 (tap_build_code) | sure | taught | L14 p2 and p3; p12: in `<a="...">` "the name `href` is missing, so the words stay plain" |
| 3 (fill_blank_code) | sure | taught | L14 p1 and p10 |
| 4 (quiz) | sure | taught | L14 p6: "Only the two words are the link" |
| 5 (quiz) | sure | taught | L15 p3 and p4 |
| 6 (tap_build_code) | sure | taught | L15 p5; L16 p7: "A file name needs both its quote marks" |
| 7 (multiple_choice_code) | half sure | taught | L15 p4: "must be the same kind". **Doubt:** a piece may be used in more than one gap, so `'` at both ends also fits that rule. No lesson says that `'` is wrong. I chose `"` because every example uses it |
| 8 (quiz) | sure | taught | The question states the rule; L15 p12 |
| 9 (quiz) | sure | taught | L16 p3, p5 and p13 |
| 10 (tap_build_code) | sure | taught | L16 p5 |
| 11 (fill_blank_code) | sure | taught | L16 p8: "usually kept in a file called index.html"; the name is also in the title |
| 12 (quiz) | sure | taught | L16 p3 and p4 |
| 13 (quiz) | sure | taught | L17 p1 and p6 |
| 14 (tap_build_code) | sure | taught | L17 p1 and p3 |
| 15 (multiple_choice_code) | sure | taught | L17 p1 and p12 |
| 16 (quiz) | sure | taught | L17 p9 and p11 |
| 17 (quiz) | sure | taught | L18 p1 and p12 |
| 18 (tap_build_code) | sure | taught | L18 p3 and p4 |
| 19 (fill_blank_code) | sure | taught | L18 p1 and p11 |
| 20 (quiz) | sure | taught | L18 p5: "Use a name only once on a page" |
| 21 (quiz) | sure | taught | L19 p1 and p4: "Text between the tags is not a name" |
| 22 (tap_build_code) | sure | taught | L19 p4 and p5 |
| 23 (fill_blank_code) | sure | taught | L19 p8 |
| 24 (quiz) | sure | taught | L19 p4: "With `#` in the `id` too, the two no longer match" |

**Limit of this test:** I know HTML in truth, so "sure" means I could quote the teaching for that card. It does not show that a real beginner would remember it. The lessons repeat the same few patterns often, and many titles spell out the answer or its order, which is why so many rows say "taught".
