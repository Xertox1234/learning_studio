All 22 folders are read to the end (21 lessons and the pool), and every scored card has an answer. I committed each answer in writing before I opened the next part, and changed none afterwards.

- **Result by route:** I found nothing "not taught". Most cards are taught, and some are worked out (marked in the tables).
- **Bias to keep in mind:** the lessons gave me the answer to every card, but I do know HTML in truth. "Sure" means I could quote the teaching, not that every beginner would find it easy.
- **One slip in method:** I opened lesson 01 part 12 (which asks nothing) and lesson 02 part 01 in the same step. No answer was affected, and every other part was opened alone.
- **Quote marks:** pieces with quote marks in them are escaped below, as in the parts.
- **Shorthand:** "L14 p1" means lesson folder 14, part 01.

## 01-two-notices-in-one-lump

```json
{"1": 0, "2": {"1": ["<p>", "Soup is hot.", "</p>"]}, "3": {"1": "Bread"}, "4": 2, "5": {"1": ["<", "/", "p", ">"]}, "6": {"1": ["<p>"], "2": ["</p>"], "3": ["<p>"], "4": ["</p>"]}, "7": 1, "8": {"1": "p"}, "9": {"1": "<p>", "2": "</p>"}, "10": {"1": "<p>", "2": "</p>", "3": "<p>", "4": "</p>"}, "11": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | p1: "p is short for paragraph" |
| 2 (tap_build_code) | sure | taught | p2 title: "the opening tag, your words, then the closing tag, which has a slash" |
| 3 (fill_blank_code) | sure | taught | p3 title: "Type Bread between the two tags" |
| 4 (quiz) | sure | taught | p4: "The closing tag has a slash before the letter" |
| 5 (tap_build_code) | sure | taught | p5: "the slash comes right after the first bracket" |
| 6 (tap_build_code) | sure | taught | p6 title: "Give each one its own pair of tags" |
| 7 (quiz) | sure | taught | p7: "Each paragraph starts on a new line, with a gap between them" |
| 8 (fill_blank_code) | sure | taught | p1: "p is short for paragraph" |
| 9 (fill_blank_code) | sure | taught | p5: "Without a slash, `<p>` starts a paragraph", and `</p>` ends it. The title does not say "paragraph", but it is the only tag shown so far |
| 10 (fill_blank_code) | sure | taught | p7: the finished code with two notices |
| 11 (quiz) | sure | taught | p11: "Joe had pressed Enter between his notices, but they still ran together" |

## 02-what-is-this-page-called

```json
{"7": 2, "8": {"1": "<h1>", "2": "</h1>"}, "11": 0, "12": {"1": "h1"}, "13": {"1": "<h1>", "2": "</h1>"}, "14": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "The browser shows a main heading large and bold" |
| 8 (multiple_choice_code) | sure | taught | p1: "`<h1>` and `</h1>` mark the main heading of a page" |
| 11 (quiz) | sure | taught | p3: "for the words that say what the whole page is about" |
| 12 (fill_blank_code) | sure | taught | p1, same words as card 8 |
| 13 (fill_blank_code) | sure | taught | p1, same words as card 8 |
| 14 (quiz) | sure | taught | p1: "The h is short for heading, and 1 means the top one" |

## 03-the-heading-that-would-not-stop

```json
{"7": 1, "8": {"1": "</h1>"}, "11": {"1": "</h1>"}, "12": {"1": "</h1>", "2": "</p>"}, "13": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "so the paragraphs after it become part of the heading" |
| 8 (multiple_choice_code) | sure | taught | p1: "The slash in `</h1>` ends the heading" |
| 11 (fill_blank_code) | sure | taught | p3: "The closing tag has the same name as the opening tag, with a slash before it" |
| 12 (fill_blank_code) | sure | taught | p3: the same words, and "give each opening tag its closing tag" |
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
| 7 (quiz) | sure | taught | p1: "Browsers usually show the words in bold, and the rest of the sentence stays as it is" |
| 8 (tap_build_code) | sure | taught | p1: "They go inside the paragraph, right round those words" |
| 11 (fill_blank_code) | sure | taught | p1: "`<strong>` and `</strong>` mark the words in a sentence that the reader must not miss" |
| 12 (fill_blank_code) | sure | taught | p1, same words |
| 13 (quiz) | sure | taught | p3: "The more you mark, the less each one stands out" |

## 06-tags-that-cross-over

```json
{"7": 1, "8": {"1": ["</strong>", "</p>"]}, "11": {"1": "</strong>", "2": "</p>"}, "12": {"1": "<strong>", "2": "</strong>", "3": "</h1>"}, "13": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | p1: "`strong` closes, then `p` closes", and L03 p1: an element goes on until its closing tag |
| 8 (tap_build_code) | sure | taught | p2 title: "the inner one before the outer one" |
| 11 (fill_blank_code) | sure | taught | p3: "the element you opened last is the one you close first" |
| 12 (fill_blank_code) | sure | taught | p3, same words, with the title naming strong |
| 13 (quiz) | sure | taught | p3: "`p` closes before the `strong` inside it. Close them in the right order anyway" |

## 07-say-it-out-loud

```json
{"7": 2, "8": {"1": ["<em>", "one", "</em>"]}, "11": {"1": "em"}, "12": {"1": "<em>", "2": "</em>", "3": "</strong>", "4": "</p>"}, "13": {"1": "h2"}, "14": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | p1: "it picks the word out from others: one lamp, and not two" |
| 8 (tap_build_code) | sure | taught | p1: "`<em>` and `</em>` mark a stressed word" |
| 11 (fill_blank_code) | sure | taught | p1, same words, and the "We do have soup" example |
| 12 (fill_blank_code) | sure | worked out | p1 for em, and L06 p3: "the element you opened last is the one you close first". First time with three elements at once |
| 13 (fill_blank_code) | sure | taught | L04 p1: "`<h2>` names a part of the page" |
| 14 (quiz) | sure | worked out | p1: "it picks the word out from others". Morning is the opposite of afternoon |

## 08-chapter-quiz-text-on-a-page

```json
{"3": {"1": "h1"}, "4": {"1": "<p>", "2": "</p>"}, "5": 1, "6": {"1": "</h2>", "2": "</p>"}, "7": {"1": "h2", "2": "h3"}, "8": {"1": ["<strong>", "Mondays", "</strong>"]}, "9": 0, "10": {"1": "<em>", "2": "</em>"}, "11": {"1": "</strong>", "2": "</p>"}, "12": 2, "13": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | L04 p1: "`<h1>` names the whole page" |
| 4 (fill_blank_code) | sure | taught | L01 p1 and p2 |
| 5 (quiz) | sure | taught | L03 p1: "the paragraphs after it become part of the heading" (shown with h1, here h2) |
| 6 (multiple_choice_code) | sure | taught | L03 p3: "The closing tag has the same name as the opening tag, with a slash before it" |
| 7 (fill_blank_code) | sure | taught | L04 p1: levels h1, h2, h3 |
| 8 (tap_build_code) | sure | taught | L05 p1: the words that "the reader must not miss" |
| 9 (quiz) | sure | worked out | L07 p1: "it picks the word out from others" |
| 10 (fill_blank_code) | sure | taught | L07 p1: "`<em>` and `</em>` mark a stressed word" |
| 11 (fill_blank_code) | sure | taught | L06 p3: "the element you opened last is the one you close first" |
| 12 (quiz) | sure | taught | L06 p3, same words |
| 13 (quiz) | sure | worked out | L01 p12: "Only the tags make a new paragraph". I counted two pairs |

## 09-a-menu-in-one-long-sentence

```json
{"7": 1, "8": {"1": ["<ul>"], "2": ["<li>"], "3": ["</li>"], "4": ["<li>"], "5": ["</li>"], "6": ["<li>"], "7": ["</li>"], "8": ["</ul>"]}, "13": {"1": "ul", "2": "li"}, "14": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "15": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "The browser puts each item on its own line, with a dot in front of it" |
| 8 (tap_build_code) | sure | taught | p1: "`<ul>` and `</ul>` go round a whole list" and "`<li>` and `</li>` go round each item" |
| 13 (fill_blank_code) | sure | taught | p1, same words |
| 14 (fill_blank_code) | sure | taught | p1, same words, and the three-item example |
| 15 (quiz) | sure | taught | p3: "make a `ul` with an `li` for each" |

## 10-first-this-then-that

```json
{"7": 2, "8": {"1": "<ol>", "2": "</ol>"}, "11": {"1": "ul", "2": "ol"}, "12": {"1": "<ol>", "2": "<li>", "3": "</li>", "4": "</ol>"}, "13": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "The browser puts a number in front of each item, starting at 1" |
| 8 (multiple_choice_code) | sure | taught | p1: "`<ol>` and `</ol>` go round a list whose order matters" |
| 11 (fill_blank_code) | sure | taught | p3: "its order matters, so use `<ol>`. If it is just as good, use `<ul>`" |
| 12 (fill_blank_code) | sure | taught | p1: "Its items are `li` elements, as in a `ul`" |
| 13 (quiz) | sure | worked out | p3: "swap two of the items in your mind" |

## 11-the-line-that-is-not-an-item

```json
{"7": 1, "8": {"1": ["<li>", "Fill the bird bath", "</li>"]}, "11": 0, "12": {"1": "h2"}, "13": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "14": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "In an `ol`, it does not count it either" |
| 8 (tap_build_code) | sure | taught | p1: "there may only be `li` elements" |
| 11 (quiz) | sure | taught | p3: "Put it above the list, before `<ul>` or `<ol>`" |
| 12 (fill_blank_code) | sure | taught | L04 p1: "`<h2>` names a part of the page" |
| 13 (fill_blank_code) | sure | taught | L09 p1: ul round the list, li round each item |
| 14 (quiz) | sure | taught | p1: "there may only be `li` elements" |

## 12-three-kinds-of-soup

```json
{"7": 0, "8": {"1": ["<ul>"], "2": ["</ul>", "</li>"]}, "11": 2, "12": {"1": "<ul>", "2": "</ul>", "3": "</li>"}, "13": {"1": "<li>", "2": "<ul>", "3": "</li>", "4": "</ul>"}, "14": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | p1: "It goes after the item's words and before the item's `</li>`". The one-line code takes slow reading |
| 8 (tap_build_code) | sure | taught | p2 title: "Close the smaller list before the item" |
| 11 (quiz) | sure | taught | p3: "the smaller list is now directly inside the big one, and it belongs to no item" |
| 12 (fill_blank_code) | sure | taught | p1: "Its `</li>` comes after that list" |
| 13 (fill_blank_code) | sure | taught | p1, same words. Repeated gaps made it slower to follow, but they fit one way only |
| 14 (quiz) | sure | taught | p3: "give them a list of their own, before that item's `</li>`" |

## 13-chapter-quiz-lists

```json
{"3": {"1": "h2", "2": "h3"}, "4": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "5": 0, "6": {"1": "<ol>", "2": "</ol>"}, "7": {"1": ["<li>", "Go in by the side door", "</li>"]}, "8": 1, "9": {"1": "</li>", "2": "</ul>"}, "10": 2, "11": {"1": ["<ul>"], "2": ["</ul>", "</li>"]}, "12": {"1": "</li>", "2": "</ul>", "3": "</li>"}, "13": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | L04 p1: heading levels |
| 4 (fill_blank_code) | sure | taught | L10 p3: "If it is just as good, use `<ul>`" |
| 5 (quiz) | sure | taught | L10 p3: "its order matters, so use `<ol>`" |
| 6 (fill_blank_code) | sure | taught | L10 p1: ol and its numbers |
| 7 (tap_build_code) | sure | taught | L11 p1: only li directly in a list |
| 8 (quiz) | sure | taught | L11 p1: "it does not count it either" |
| 9 (multiple_choice_code) | sure | taught | L09 p3: "Close the list after its last item" |
| 10 (quiz) | sure | taught | L09 p3: "the next paragraph is set in from the left like the items", and L11 p1: no bullet |
| 11 (tap_build_code) | sure | taught | L12 p1 and p3 |
| 12 (fill_blank_code) | sure | taught | L06 p3: last opened, first closed, and L12 p1 |
| 13 (quiz) | sure | taught | L12 p1: "before the item's `</li>`" |

## 14-an-address-nobody-can-press

```json
{"1": 0, "2": {"1": ["<a href=\"https://seedswap.example\">", "Seed swap", "</a>"]}, "3": {"1": ["<a", "href=", "\"https://seedswap.example\"", ">"]}, "4": 2, "5": {"1": ["<a href=\"https://seedswap.example\">"], "2": ["</a>"]}, "6": 1, "7": {"1": ["</a>"]}, "8": {"1": "href"}, "9": {"1": "a", "2": "href"}, "10": {"1": "<p>", "2": "href", "3": "</a>", "4": "</p>"}, "11": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | p1: "The a tag turns words into a link. The address goes inside the opening tag, after href" |
| 2 (tap_build_code) | sure | taught | p2 title: "the opening tag with the address, the words people press, then the closing tag" |
| 3 (tap_build_code) | sure | taught | p3 title gives all four steps in order |
| 4 (quiz) | sure | taught | p3: "The address does not show" |
| 5 (tap_build_code) | sure | taught | p2: "The `a` tags go round the words" |
| 6 (quiz) | sure | taught | p2: "`href` says where the link goes" |
| 7 (tap_build_code) | sure | taught | p6: "The link ends after swap", with `</a>` there |
| 8 (fill_blank_code) | sure | taught | p4: "href is an attribute... First comes its name, href" |
| 9 (fill_blank_code) | sure | taught | p1 and p4, same words |
| 10 (fill_blank_code) | sure | taught | p6 finished code, and L06 p3 for the order |
| 11 (quiz) | sure | taught | p4: "First comes its name, href, then an equals sign" |

## 15-the-link-that-vanished

```json
{"1": 0, "2": {"1": ["\""]}, "3": 0, "4": {"1": ["\""]}, "5": {"1": ["\""], "2": ["\""]}, "6": 2, "7": 2, "8": {"1": ["\""], "2": ["\""], "3": ["\""], "4": ["\""]}, "9": {"1": "a", "2": "href"}, "10": 0, "11": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | p1: "between two quote marks, one at each end" |
| 2 (tap_build_code) | sure | taught | p2 title. There is only one piece, so nothing to choose |
| 3 (quiz) | sure | taught | p3: "the browser took everything after the first one as part of the address, so none of it showed" |
| 4 (tap_build_code) | sure | taught | p4 title. Again only one piece |
| 5 (tap_build_code) | sure | taught | p5 title: "must be the same kind", and only `"` comes twice |
| 6 (quiz) | sure | taught | p6: "If it starts with " and ends with ', the browser goes on looking for another "" |
| 7 (quiz) | sure | taught | p4: "The second quote mark is missing, so the browser takes the rest as part of the address" |
| 8 (tap_build_code) | sure | taught | p6: "Both ends have the same mark" |
| 9 (fill_blank_code) | sure | taught | L14 p1 and p4 |
| 10 (quiz) | sure | taught | p8: "The page stops where the opening tag starts, because that tag has no second quote mark" |
| 11 (quiz) | sure | taught | p1: "one at each end" |

## 16-next-door-on-the-same-site

```json
{"1": 0, "2": {"1": ["<a href=\"garden.html\">", "See the garden", "</a>"]}, "3": 2, "4": {"1": ["<a href=\"", "garden.html", "\">"]}, "5": 0, "6": {"1": ["\""]}, "7": {"1": "workshop.html"}, "8": 1, "9": {"1": "href", "2": "kitchen.html"}, "10": {"1": "a", "2": "href", "3": "index.html"}, "11": 2, "12": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | p1: "the file's name ends in .html" |
| 2 (tap_build_code) | sure | taught | p2 title: "put its file name in href" |
| 3 (quiz) | sure | taught | p3: "The browser looks for garden.html on the same site as the page you are on" |
| 4 (tap_build_code) | sure | taught | p3: "so the file name is enough", which rules out `https://` |
| 5 (quiz) | sure | taught | p5: "the browser would look for a whole website called garden.html" |
| 6 (tap_build_code) | sure | taught | L15 p6: "Both ends have the same mark" |
| 7 (fill_blank_code) | sure | worked out | The title lists the files, and p3 has `<a href="workshop.html">Mend a lamp</a>` |
| 8 (quiz) | sure | taught | p8: "usually kept in a file called index.html", and p6: "leave `https://` out" |
| 9 (fill_blank_code) | sure | worked out | p2 title for href. Soup belongs to the kitchen (Alto's soup in p1 and earlier lessons) |
| 10 (fill_blank_code) | sure | taught | p9: "`href` needs the file's real name, and that is `index.html`". The title gives no file list this time, so it rests on remembering the name |
| 11 (quiz) | sure | taught | p6: "`https://` starts the address of a website" |
| 12 (quiz) | sure | taught | The question: "must give a page's whole file name" |

## 17-click-here-for-what

```json
{"1": 1, "2": {"1": ["Soup in the kitchen"], "2": ["Bus times"]}, "3": 2, "4": 1, "5": 2, "6": {"1": ["<a href=\"", "garden.html", "\">", "Jobs in the garden", "</a>"]}, "7": 0, "8": {"1": "gallery.html"}, "9": {"1": "a", "2": "href"}, "10": 1, "11": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | p1: "Good link words say where the link goes" |
| 2 (tap_build_code) | sure | taught | p2: "“Bus times” tells you what you get... “Click here” could lead anywhere" |
| 3 (quiz) | sure | taught | p2, same words |
| 4 (quiz) | sure | taught | p2: "“Bus times” tells you what you get". Small doubt: before the answer, nothing said why the address itself is poor wording, and it does in a way say where the link goes |
| 5 (quiz) | sure | taught | p1: "Good link words say where the link goes" |
| 6 (tap_build_code) | sure | taught | L16 p4 and p5 for the tag, L15 p6 for the same marks, p2 for the words |
| 7 (quiz) | sure | taught | p3: "“Click here” did not say which was which" |
| 8 (fill_blank_code) | sure | worked out | L16 p7 links "photographs" to gallery.html, and the gallery page is about photographs |
| 9 (fill_blank_code) | sure | taught | L14 p1 and p4 |
| 10 (quiz) | sure | taught | p9: "The words of a link are a promise, and the file in href keeps it" |
| 11 (quiz) | sure | taught | p1 and p5: the words say what is there |

## 18-which-part-do-you-mean

```json
{"1": 0, "2": {"1": ["<h2", "id=\"soup\"", ">"]}, "3": 1, "4": {"1": ["id=\"lamp-kit\""], "2": ["id=\"bike-kit\""]}, "5": 2, "6": 0, "7": {"1": ["\""]}, "8": {"1": "id"}, "9": {"1": "h3"}, "10": {"1": "id", "2": "show"}, "11": 2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | p1: "The attribute id gives it one" |
| 2 (tap_build_code) | sure | taught | p2 title: "start the tag, give it the id, then close the bracket" |
| 3 (quiz) | sure | taught | p3: "The page shows the heading, and not its name" |
| 4 (tap_build_code) | sure | taught | p4 title: "An id has no spaces, so its words are joined with a hyphen" |
| 5 (quiz) | sure | taught | p2: "The name is the value of `id`" |
| 6 (quiz) | sure | taught | p6: "If two parts share one, a link goes to the first" |
| 7 (tap_build_code) | sure | taught | L15 p6: "Both ends have the same mark" |
| 8 (fill_blank_code) | sure | taught | p1: "The attribute id gives it one" |
| 9 (fill_blank_code) | sure | taught | L04 p1: "`<h3>` names a part of that part" |
| 10 (fill_blank_code) | sure | taught | p1 for id. The title pairs the name show with the photographs |
| 11 (quiz) | sure | taught | p2: "The name is the value of `id`" |

## 19-straight-to-the-soup

```json
{"1": 0, "2": {"1": ["<a href=\"", "#", "soup", "\">"]}, "3": 1, "4": {"1": ["\"#flatbread\""], "2": ["\"flatbread\""]}, "5": 2, "6": {"1": ["\""]}, "7": {"1": "#rain"}, "8": 0, "9": {"1": "opening-times"}, "10": {"1": "a", "2": "href"}, "11": 2, "12": {"1": "href", "2": "#jobs", "3": "id"}, "13": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | p1: "the sign # means a part of this page, and the part's id comes after it" |
| 2 (tap_build_code) | sure | taught | p2 title: "start the tag, add #, then the name, then finish the tag" |
| 3 (quiz) | sure | taught | p3: "The # goes only in the link. The id is soup, with no #" |
| 4 (tap_build_code) | sure | taught | p4 title: "Put # and the name in the link, and only the name in the heading" |
| 5 (quiz) | sure | taught | p5: "pressing the link leaves you where you are" |
| 6 (tap_build_code) | sure | taught | L15 p6: "Both ends have the same mark" |
| 7 (fill_blank_code) | sure | taught | p1, same words as card 1 |
| 8 (quiz) | sure | taught | p1: "# means a part of this page" |
| 9 (fill_blank_code) | sure | taught | p3: "with no #" |
| 10 (fill_blank_code) | sure | taught | L14 p1 and p4 |
| 11 (quiz) | sure | taught | L17 p1: "Good link words say where the link goes" |
| 12 (fill_blank_code) | sure | taught | p3 finished code, and p1 |
| 13 (quiz) | sure | taught | p8: "must match the id letter for letter, capitals too" |

## 20-one-menu-for-the-whole-site

```json
{"1": 2, "2": {"1": ["<li>", "<a href=\"kitchen.html\">", "Kitchen", "</a>", "</li>"]}, "3": {"1": ["<ul>"], "2": ["</ul>"]}, "4": 1, "5": {"1": ["\""]}, "6": 0, "7": {"1": ["<li>"], "2": ["</li>"]}, "8": {"1": "workshop.html", "2": "gallery.html"}, "9": {"1": "href", "2": "index.html"}, "10": {"1": "</a>", "2": "</li>", "3": "</ul>"}, "11": {"1": "<li>", "2": "a", "3": "href", "4": "gallery.html", "5": "</a>", "6": "</li>"}, "12": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | p1: "Each link goes inside an item of its own" |
| 2 (tap_build_code) | sure | taught | p2: "The item goes round the link" |
| 3 (tap_build_code) | sure | taught | L09 p1: "`<ul>` and `</ul>` go round a whole list" |
| 4 (quiz) | sure | taught | L06 p3: "the element you opened last is the one you close first" |
| 5 (tap_build_code) | sure | taught | L15 p6: "Both ends have the same mark" |
| 6 (quiz) | sure | taught | L17 p1 and p12: gallery.html "is a name for the browser, not for people" |
| 7 (tap_build_code) | sure | taught | p2: "Only `li` may stand directly in a list" |
| 8 (fill_blank_code) | sure | taught | L16 p2: "put its file name in href". The title lists the files |
| 9 (fill_blank_code) | sure | taught | L16 p9: the home page's file is index.html. No file list here, so it rests on memory |
| 10 (fill_blank_code) | sure | taught | L06 p3, same words as card 4 |
| 11 (fill_blank_code) | sure | taught | p3 finished code. Six gaps on one line is a lot, but each piece had been shown |
| 12 (quiz) | sure | taught | L16 p2 and L14 p2: "`href` says where the link goes" |

## 21-chapter-quiz-links

```json
{"1": {"1": "<ul>", "2": "<li>", "3": "</li>", "4": "</ul>"}, "2": {"1": ["<li>", "<a href=\"kitchen.html\">", "Kitchen", "</a>", "</li>"]}, "3": 1, "4": {"1": "a", "2": "href"}, "5": 2, "6": {"1": ["\""], "2": ["\""]}, "7": {"1": "href", "2": "workshop.html"}, "8": 0, "9": 1, "10": {"1": "id"}, "11": {"1": "#seed-day"}, "12": 2, "13": 0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (fill_blank_code) | sure | taught | L10 p3: "If it is just as good, use `<ul>`", and L20 p1 |
| 2 (tap_build_code) | sure | taught | L20 p2 and p3 |
| 3 (quiz) | sure | taught | L20 p1: "Each link goes inside an item of its own" |
| 4 (fill_blank_code) | sure | taught | L14 p1 and p4 |
| 5 (quiz) | sure | taught | L15 p3 and p4 |
| 6 (tap_build_code) | sure | taught | L15 p5: "must be the same kind" |
| 7 (fill_blank_code) | sure | taught | L16 p2. The title names the workshop and lists the files |
| 8 (quiz) | sure | taught | L16 p6: "leave `https://` out". The question says "whole file name" |
| 9 (quiz) | sure | taught | L17 p1 and p5 |
| 10 (fill_blank_code) | sure | taught | L18 p1: "The attribute id gives it one" |
| 11 (fill_blank_code) | sure | taught | L19 p1: # and then the part's id |
| 12 (quiz) | sure | taught | L18 p7: "Give each part a name of its own" |
| 13 (quiz) | sure | taught | L19 p1: "# means a part of this page" |

## pool-links (pool)

Only the lesson folders and the item itself were counted here.

```json
{"1": 0, "2": {"1": ["<a href=\"https://weather.example\">", "the forecast", "</a>"]}, "3": {"1": "a", "2": "href"}, "4": 2, "5": 1, "6": {"1": ["\""]}, "7": {"1": "\""}, "8": 2, "9": 1, "10": {"1": ["<a href=\"", "concerts.html", "\">"]}, "11": {"1": "href", "2": "index.html"}, "12": 0, "13": 1, "14": {"1": ["Our next concerts"], "2": ["Join the choir"]}, "15": {"1": "Map of the museum"}, "16": 2, "17": 1, "18": {"1": ["<h2", "id=\"late-opening\"", ">"]}, "19": {"1": "id", "2": "rye"}, "20": 2, "21": 0, "22": {"1": ["\"#tickets\""]}, "23": {"1": "#young-swimmers"}, "24": 1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | L14 p1: "The a tag turns words into a link. The address goes inside the opening tag, after href" |
| 2 (tap_build_code) | sure | taught | L14 p12: in `<a="...">` "the name `href` is missing, so the words stay plain" |
| 3 (fill_blank_code) | sure | taught | L14 p1 and p4 |
| 4 (quiz) | sure | taught | L14 p2: "The `a` tags go round the words", and p6: "the rest of the sentence is plain" |
| 5 (quiz) | sure | taught | L15 p3 and p4 |
| 6 (tap_build_code) | sure | taught | L15 p6: "Both ends have the same mark" |
| 7 (multiple_choice_code) | sure | taught | L15 p7: "a double quote mark ends it. The `>` comes after that" |
| 8 (quiz) | sure | taught | L15 p6 and p12 |
| 9 (quiz) | sure | taught | L16 p6 and p13: the whole file name, no `https://` |
| 10 (tap_build_code) | sure | taught | L16 p3 and p5 |
| 11 (fill_blank_code) | sure | taught | L16 p8: "usually kept in a file called index.html" |
| 12 (quiz) | sure | taught | L16 p3: "on the same site as the page you are on" |
| 13 (quiz) | sure | taught | L17 p6: "still makes sense when you read the link alone" |
| 14 (tap_build_code) | sure | taught | L17 p2 and p3 |
| 15 (multiple_choice_code) | sure | taught | L17 p1 and p12 |
| 16 (quiz) | sure | taught | L17 p9: "The words of a link are a promise, and the file in href keeps it" |
| 17 (quiz) | sure | taught | L18 p12: "Only `id` gives a part its name" |
| 18 (tap_build_code) | sure | taught | L18 p2 and p12 |
| 19 (fill_blank_code) | sure | taught | L18 p1 and p2 |
| 20 (quiz) | sure | taught | L18 p6: "Use a name only once on a page" |
| 21 (quiz) | sure | taught | L19 p1, and p4: "Text between the tags is not a name" |
| 22 (tap_build_code) | sure | taught | L19 p1 and p4 |
| 23 (fill_blank_code) | sure | taught | L19 p1 and p8 |
| 24 (quiz) | sure | taught | L19 p3: "The # goes only in the link", and p4: "With `#` in the `id` too, the two no longer match" |
