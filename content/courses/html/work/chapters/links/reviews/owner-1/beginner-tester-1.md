All 22 folders were read in order, one part at a time, under /private/tmp/claude-501/s/159152791903/scratchpad/beginner-1/. Every answer below was written down before the next part was opened and was not changed afterwards. Total scored cards: 176. No card came out as "not taught".

Notation in the tables: "L14 p03" means lesson folder 14, file part-03.md. "Question" means the card's own wording. Quote marks inside JSON pieces are escaped as `\"`.

---

## 01-two-notices-in-one-lump

```json
{"1":0,"2":{"1":["<p>","Soup is hot.","</p>"]},"3":{"1":"Bread"},"4":2,"5":{"1":["<","/","p",">"]},"6":{"1":["<p>"],"2":["</p>"],"3":["<p>"],"4":["</p>"]},"7":1,"8":{"1":"p"},"9":{"1":"<p>","2":"</p>"},"10":{"1":"<p>","2":"</p>","3":"<p>","4":"</p>"},"11":2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Question: "A tag is a short label in pointed brackets, and p is short for paragraph." |
| 2 (tap_build_code) | sure | taught | Question: "the opening tag, your words, then the closing tag, which has a slash"; L01 p02: "`<p>` is the paragraph tag." |
| 3 (fill_blank_code) | sure | taught | Question: "Type Bread between the two tags." |
| 4 (quiz) | sure | taught | Question: "The closing tag has a slash before the letter"; L01 p03 code `<p>Soup is hot.</p>`. |
| 5 (tap_build_code) | sure | taught | L01 p05: "In `</p>` the slash comes right after the first bracket." |
| 6 (tap_build_code) | sure | taught | Question: "Give each one its own pair of tags"; L01 p03 code `<p>Soup is hot.</p>`. |
| 7 (quiz) | half sure | worked out | L01 p07: "Each paragraph starts on a new line, with a gap between them"; L01 p03: "The page shows your words, and not the tags." Doubt: here the code is all on one line, and that case had not been shown yet, so "side by side" was tempting. |
| 8 (fill_blank_code) | sure | taught | L01 p01: "p is short for paragraph." |
| 9 (fill_blank_code) | sure | taught | L01 p09 code `<p>The front door is shut.</p>`. |
| 10 (fill_blank_code) | sure | taught | L01 p07 code: `<p>Soup is from 12 to 3.</p>` / `<p>You can sit all day.</p>`. |
| 11 (quiz) | sure | taught | L01 p11: "Joe had pressed Enter between his notices, but they still ran together." |

## 02-what-is-this-page-called

```json
{"7":2,"8":{"1":"<h1>","2":"</h1>"},"11":0,"12":{"1":"h1"},"13":{"1":"<h1>","2":"</h1>"},"14":1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | L02 p01 card 5: "`<h1>` and `</h1>` mark the main heading of a page"; "The browser shows a main heading large and bold." |
| 8 (multiple_choice_code) | sure | taught | L02 p01 card 5, same words; card 6 code `<h1>Maple Yard Garden</h1>`. |
| 11 (quiz) | sure | taught | L02 p03 card 10: "use one `<h1>`, for the words that say what the whole page is about." |
| 12 (fill_blank_code) | sure | taught | L02 p03 code `<h1>Maple Yard Gallery</h1>`. |
| 13 (fill_blank_code) | sure | taught | L02 p05 code `<h1>Maple Yard Workshop</h1>`. |
| 14 (quiz) | sure | taught | L02 p01 card 5: "The h is short for heading, and 1 means the top one." The option `<h>` was ruled out only because it was never shown. |

## 03-the-heading-that-would-not-stop

```json
{"7":1,"8":{"1":"</h1>"},"11":{"1":"</h1>"},"12":{"1":"</h1>","2":"</p>"},"13":2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | L03 p01 card 5: "The browser carries on with an element until it finds the closing tag ... so the paragraphs after it become part of the heading." |
| 8 (multiple_choice_code) | sure | taught | L03 p01 card 6: "The slash in `</h1>` ends the heading." |
| 11 (fill_blank_code) | sure | taught | L03 p03: "The closing tag has the same name as the opening tag, with a slash before it." |
| 12 (fill_blank_code) | sure | taught | L03 p03, same words; L03 p03 card 10: "give each opening tag its closing tag." |
| 13 (quiz) | sure | taught | L03 p01 card 5: "If you leave the slash out, you have written another opening tag." |

## 04-which-part-belongs-where

```json
{"7":0,"8":{"1":"h2","2":"h2","3":"h3"},"11":{"1":"h2","2":"h3"},"12":{"1":"<h2>","2":"</h2>"},"13":2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | L04 p01 card 5: "An `<h2>` belongs to the `<h1>`." |
| 8 (multiple_choice_code) | sure | taught | L04 p01 card 5: "`<h2>` names a part of the page, and `<h3>` names a part of that part." |
| 11 (fill_blank_code) | sure | taught | Same words; L04 p03: "Watering is a part of helping out, so it goes one level down, to h3." |
| 12 (fill_blank_code) | sure | taught | L04 p01 card 5: "`<h2>` names a part of the page"; L04 p04 code `<h2>The show: Rain on Glass</h2>`. |
| 13 (quiz) | sure | taught | L04 p03 card 10: "Do not jump from `<h1>` to `<h3>`, or it looks as if a part is missing." |

## 05-the-line-nobody-noticed

```json
{"7":2,"8":{"1":["<strong>","side door","</strong>"]},"11":{"1":"strong"},"12":{"1":"<strong>","2":"</strong>"},"13":0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | L05 p01 card 5: "`<strong>` and `</strong>` mark the words in a sentence that the reader must not miss"; card 6: "Only the time is between the `strong` tags." |
| 8 (tap_build_code) | sure | taught | L05 p01 card 6 code `<strong>at 5</strong>`; card 5: "They go inside the paragraph, right round those words." |
| 11 (fill_blank_code) | sure | taught | L05 p03 code `<strong>side door</strong>`. |
| 12 (fill_blank_code) | sure | taught | L05 p03: "The opening tag goes right before the words and the closing tag right after them." |
| 13 (quiz) | sure | taught | L05 p03 card 10: "The more you mark, the less each one stands out." |

## 06-tags-that-cross-over

```json
{"7":1,"8":{"1":["</strong>","</p>"]},"11":{"1":"</strong>","2":"</p>"},"12":{"1":"<strong>","2":"</strong>","3":"</h1>"},"13":0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | L06 p01 card 6: "`strong` closes, then `p` closes"; L03 p01 heading: "An element ends at its closing tag." Nothing had used the words "still open at a word"; I read along the line to see which closing tags came before "sharp". |
| 8 (tap_build_code) | sure | taught | Question: "the inner one before the outer one"; L06 p01 card 5: "An inner element has to end before the outer one does." |
| 11 (fill_blank_code) | sure | taught | L06 p03 card 10: "the element you opened last is the one you close first." |
| 12 (fill_blank_code) | sure | worked out | `strong` inside a heading had not been shown. Question: "Mark the word today with strong, then close the heading"; L06 p03 card 10 (as above); L03 for `</h1>`. |
| 13 (quiz) | sure | taught | L06 p03: "strong was opened last, so it is closed first. Then the paragraph can end. With </p> first ... the tags cross." |

## 07-say-it-out-loud

```json
{"7":2,"8":{"1":["<em>","one","</em>"]},"11":{"1":"em"},"12":{"1":"<em>","2":"</em>","3":"</strong>","4":"</p>"},"13":{"1":"h2"},"14":1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | worked out | L07 p01 card 5: "it picks the word out from others: one lamp, and not two"; the `em` in the question is round "this". |
| 8 (tap_build_code) | sure | taught | L07 p01 card 5: "`<em>` and `</em>` mark a stressed word"; intro: "his voice leans on the word one." |
| 11 (fill_blank_code) | sure | taught | L07 p01 card 5, same words; L07 p03 code `<em>one</em>`. |
| 12 (fill_blank_code) | sure | worked out | Three elements deep had not been shown. L07 p01 card 5 for `em`; L06 p03 card 10: "the element you opened last is the one you close first." |
| 13 (fill_blank_code) | sure | taught | L04 p01 card 5: "`<h2>` names a part of the page." |
| 14 (quiz) | sure | worked out | L07 p03 card 10: "listen for the word that your voice leans on"; L07 p01 card 5: "one lamp, and not two" (so: morning, and not afternoon). |

## 08-chapter-quiz-text-on-a-page

```json
{"3":{"1":"h1"},"4":{"1":"<p>","2":"</p>"},"5":1,"6":{"1":"</h2>","2":"</p>"},"7":{"1":"h2","2":"h3"},"8":{"1":["<strong>","Mondays","</strong>"]},"9":0,"10":{"1":"<em>","2":"</em>"},"11":{"1":"</strong>","2":"</p>"},"12":2,"13":2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | L02 p03 card 10: "one `<h1>`, for the words that say what the whole page is about"; L02 p06 code `<h1>Maple Yard</h1>`. |
| 4 (fill_blank_code) | sure | taught | L01 p10: "The opening tag starts the paragraph. The closing tag, with its slash, ends it." |
| 5 (quiz) | sure | worked out | L03 p01 card 5: "`<h1>Workshop<h1>` starts a heading twice and ends it nowhere, so the paragraphs after it become part of the heading." That was shown for h1; I took it to hold for h2. |
| 6 (multiple_choice_code) | sure | taught | L03 p03: "The closing tag has the same name as the opening tag, with a slash before it." |
| 7 (fill_blank_code) | sure | taught | L04 p01 card 5: "`<h2>` names a part of the page, and `<h3>` names a part of that part." |
| 8 (tap_build_code) | sure | taught | L05 p05 code `<strong>shut on Mondays</strong>`; L05 p01 card 5. |
| 9 (quiz) | sure | taught | L07 p02: "The `em` is round this, so the sentence picks out one photograph from the others." |
| 10 (fill_blank_code) | sure | taught | L07 p01 card 5: "`<em>` and `</em>` mark a stressed word"; L07 p05 code `<em>not</em>`. |
| 11 (fill_blank_code) | sure | taught | L06 p04 code `<strong>one lamp</strong></p>`; "strong is inside the paragraph, so it ends first." |
| 12 (quiz) | sure | taught | L06 p05: "Here the outer element is a heading, and the order is the same: strong was opened last, so it is closed first." |
| 13 (quiz) | sure | worked out | L01 p07: "Each paragraph starts on a new line" and L01 p06: "Give each one its own pair of tags". I counted the pairs of p tags; nothing had said that two sentences in one pair are still one paragraph. |

## 09-a-menu-in-one-long-sentence

```json
{"7":1,"8":{"1":["<ul>"],"2":["<li>"],"3":["</li>"],"4":["<li>"],"5":["</li>"],"6":["<li>"],"7":["</li>"],"8":["</ul>"]},"13":{"1":"ul","2":"li"},"14":{"1":"<ul>","2":"<li>","3":"</li>","4":"</ul>"},"15":2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | L09 p01 card 5: "`<li>` and `</li>` go round each item ... each item on its own line, with a dot in front of it." Two `li` pairs in the question. |
| 8 (tap_build_code) | sure | taught | L09 p01 card 6 code (the bike class list); "Each `li` is closed at the end of its line, and the `ul` is closed after the last item." |
| 13 (fill_blank_code) | sure | taught | L09 p01 card 5: "`<ul>` and `</ul>` go round a whole list ... Inside it, `<li>` and `</li>` go round each item." |
| 14 (fill_blank_code) | sure | taught | L09 p04 finished code (Postcards, Prints, Frames). |
| 15 (quiz) | sure | taught | L09 p03: "The ul tags hold the whole list, and each food has its own pair of li tags"; L09 p02: "Bread and cheese are two things to eat, but they are in one item." |

## 10-first-this-then-that

```json
{"7":2,"8":{"1":"<ol>","2":"</ol>"},"11":{"1":"ul","2":"ol"},"12":{"1":"<ol>","2":"<li>","3":"</li>","4":"</ol>"},"13":0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | L10 p01 card 5: "The browser puts a number in front of each item, starting at 1. You do not type the numbers." |
| 8 (multiple_choice_code) | sure | taught | L10 p01 card 5: "`<ol>` and `</ol>` go round a list whose order matters." |
| 11 (fill_blank_code) | sure | taught | L10 p03 card 10: "If the list is now wrong, its order matters, so use `<ol>`. If it is just as good, use `<ul>`." |
| 12 (fill_blank_code) | sure | taught | L10 p01 card 6 code (`<ol>` with three `<li>`); card 5: "Its items are `li` elements, as in a `ul`." |
| 13 (quiz) | sure | worked out | L10 p03 card 10: "swap two of the items in your mind. If the list is now wrong, its order matters." I tried the swap on each of the three lists. |

## 11-the-line-that-is-not-an-item

```json
{"7":1,"8":{"1":["<li>","Fill the bird bath","</li>"]},"11":0,"12":{"1":"h2"},"13":{"1":"<ul>","2":"<li>","3":"</li>","4":"</ul>"},"14":2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | L11 p01 card 5: "The browser still shows anything else you put there, but with no bullet or number. In an `ol`, it does not count it either." |
| 8 (tap_build_code) | sure | taught | L11 p01 card 5: "Directly inside a `ul` or an `ol`, there may only be `li` elements"; card 3 code shows the other jobs in `<li>`. |
| 11 (quiz) | sure | taught | L11 p03 card 10: "A heading that names the whole list is not one of its items. Put it above the list, before `<ul>` or `<ol>`." |
| 12 (fill_blank_code) | sure | taught | L04 p01 card 5: "`<h2>` names a part of the page." |
| 13 (fill_blank_code) | sure | taught | L09 p05 finished code (Old shoes, A hat); L09 p01 card 5 (bullets come from `ul`). |
| 14 (quiz) | sure | taught | L11 p01 card 5 (only `li` directly in a list); L09 p01 card 5: "Words with no `li` round them get no bullet." |

## 12-three-kinds-of-soup

```json
{"7":0,"8":{"1":["<ul>"],"2":["</ul>","</li>"]},"11":2,"12":{"1":"<ul>","2":"</ul>","3":"</li>"},"13":{"1":"<li>","2":"<ul>","3":"</li>","4":"</ul>"},"14":1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 7 (quiz) | sure | taught | L12 p01 card 5: "It goes after the item's words and before the item's `</li>`." |
| 8 (tap_build_code) | sure | taught | Question: "Close the smaller list before the item"; L12 p01 card 6: "Its `</li>` comes after that list." |
| 11 (quiz) | sure | taught | L12 p03 card 10: "In `<li>Soup</li><ul>` the item ends before the smaller list starts ... it belongs to no item." |
| 12 (fill_blank_code) | sure | taught | L12 p01 card 6 code (Tools with a pump and a spanner). |
| 13 (fill_blank_code) | sure | worked out | A `ul` inside an item of an `ol` had not been shown. L12 p01 card 6 for the shape; L10 p01 card 5: "Its items are `li` elements, as in a `ul`"; question says "bulleted list", and bullets are `ul` (L09 p01 card 5). |
| 14 (quiz) | sure | taught | L12 p05: "The smaller list opens after the word Prints and closes after its last size. Only then does the item Prints close." |

## 13-chapter-quiz-lists

```json
{"3":{"1":"h2","2":"h3"},"4":{"1":"<ul>","2":"<li>","3":"</li>","4":"</ul>"},"5":0,"6":{"1":"<ol>","2":"</ol>"},"7":{"1":["<li>","Go in by the side door","</li>"]},"8":1,"9":{"1":"</li>","2":"</ul>"},"10":2,"11":{"1":["<ul>"],"2":["</ul>","</li>"]},"12":{"1":"</li>","2":"</ul>","3":"</li>"},"13":0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 3 (fill_blank_code) | sure | taught | L04 p01 card 5: "`<h2>` names a part of the page, and `<h3>` names a part of that part." |
| 4 (fill_blank_code) | sure | taught | L10 p03 card 10: "If it is just as good, use `<ul>`"; L09 p05 finished code. |
| 5 (quiz) | sure | taught | L10 p01 card 5: "`<ol>` and `</ol>` go round a list whose order matters." |
| 6 (fill_blank_code) | sure | taught | Question: "to make it a numbered list"; L10 p01 card 5: "The browser puts a number in front of each item." |
| 7 (tap_build_code) | sure | taught | L11 p03: "In li tags the line is an item, so it has a bullet like the other jobs. A p tag would put a paragraph there again." |
| 8 (quiz) | sure | taught | L11 p02: "The browser counts only the `li` elements ... The line about soup is a paragraph, so it has no number and is not counted." |
| 9 (multiple_choice_code) | sure | taught | L09 p03 card 12: "Close the list after its last item"; L09 p01 card 6: "Each `li` is closed at the end of its line." |
| 10 (quiz) | sure | taught | L09 p03 card 12: "Without `</ul>`, the browser carries on with the list, and the next paragraph is set in from the left like the items." |
| 11 (tap_build_code) | sure | taught | L12 p03 finished code `</ul></li>`; "The smaller list was opened last, so it closes first, and then the item that holds it." |
| 12 (fill_blank_code) | sure | taught | L12 p05 finished code (Prints with Small and Large); question: "the inner ones before the outer ones." |
| 13 (quiz) | sure | taught | L12 p07: "The smaller `ul` opens and closes before the `</li>` of Tea." |

## 14-an-address-nobody-can-press

```json
{"1":0,"2":{"1":["<a href=\"https://seedswap.example\">","Seed swap","</a>"]},"3":{"1":["<a","href=","\"https://seedswap.example\"",">"]},"4":2,"5":{"1":["<a href=\"https://seedswap.example\">"],"2":["</a>"]},"6":{"1":"a","2":"href"},"7":{"1":["</a>"]},"8":1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Question: "The a tag turns words into a link. The address goes inside the opening tag, after href." |
| 2 (tap_build_code) | sure | taught | Question: "the opening tag with the address, the words people press, then the closing tag"; L14 p02 shows the whole link. |
| 3 (tap_build_code) | sure | taught | Question: "start it, write href=, give the address in quote marks, then close the bracket." Small doubt: the finished link in L14 p03 has a space between `<a` and `href=`, and no piece is a space, so I trusted the app to put it in. |
| 4 (quiz) | sure | taught | L14 p03: "The words are blue and underlined now ... The address does not show." |
| 5 (tap_build_code) | sure | taught | L14 p02: "The `a` tags go round the words"; question: "Make only those two words a link." |
| 6 (fill_blank_code) | sure | taught | L14 p04: "href is an attribute ... First comes its name, href, then an equals sign"; question at card 1: "The a tag turns words into a link." |
| 7 (tap_build_code) | sure | taught | L14 p06: "The link ends after swap ... The piece </p> would have ended the whole paragraph there." |
| 8 (quiz) | sure | taught | L14 p04 code `<a href="https://seedswap.example">Seed swap</a>` and "First comes its name, href, then an equals sign. Then comes its value in quote marks." |

## 15-the-link-that-vanished

```json
{"1":0,"2":{"1":["\""]},"3":2,"4":{"1":["\""]},"5":{"1":["\""],"2":["\""]},"6":0,"7":1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Question: "The address in an opening tag sits between two quote marks, one at each end." |
| 2 (tap_build_code) | sure | taught | Question: "Put the missing quote mark after the address." Only one piece is offered. |
| 3 (quiz) | sure | taught | L15 p03: "With no second quote mark, the browser took everything after the first one as part of the address, so none of it showed." |
| 4 (tap_build_code) | sure | taught | Question: "Its first quote mark is missing, so put it before the address." Only one piece is offered. |
| 5 (tap_build_code) | sure | worked out | Question: "The two quote marks round an address must be the same kind." Nothing said which kind; I chose the double mark because every link shown so far used it (for example L15 p05) and because it is the piece that comes twice. |
| 6 (quiz) | sure | taught | L15 p04: "The page stops where the opening tag starts, because that tag has no second quote mark." |
| 7 (quiz) | sure | taught | L15 p06: "Both ends have the same mark, so the browser knows where the address stops"; L15 p05: "Without the first mark, the browser took the one at the end as part of the address." |

## 16-next-door-on-the-same-site

```json
{"1":0,"2":{"1":["<a href=\"garden.html\">","See the garden","</a>"]},"3":{"1":["<a href=\"","garden.html","\">"]},"4":{"1":"workshop.html"},"5":1,"6":{"1":"a","2":"href","3":"index.html"},"7":2,"8":0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Question: "Each page of a website is kept in a file, and the file's name ends in .html." |
| 2 (tap_build_code) | sure | taught | Question: "To link to a page of your own site, put its file name in href ... the opening tag, the words, the closing tag." |
| 3 (tap_build_code) | sure | taught | L16 p03: "The browser looks for garden.html on the same site as the page you are on, so the file name is enough." |
| 4 (fill_blank_code) | sure | worked out | The file list is in the question. That lamps belong to the workshop comes from the story: L03 p01 "Orb runs the workshop" with "The lamp class is on Tuesday at 6." |
| 5 (quiz) | sure | taught | Question: "The home page of a site is usually kept in a file called index.html"; L16 p04: "With https:// in front, the browser would look for a whole website." |
| 6 (fill_blank_code) | sure | taught | L16 p06: "`href` needs the file's real name, and that is `index.html`"; L14 p07: "a makes the words a link ... href holds the address." |
| 7 (quiz) | sure | worked out | L15 p02 shows `<a href="https://lampshop.example">`; L16 p06: "With `https://` in front, the browser would look for another website." Nothing had yet said outright that another website must start with https://. |
| 8 (quiz) | sure | taught | Question: "a link must give a page's whole file name"; L16 p06 on `https://` (as above). |

## 17-click-here-for-what

```json
{"1":1,"2":{"1":["Soup in the kitchen"],"2":["Bus times"]},"3":2,"4":{"1":["<a href=\"","garden.html","\">","Jobs in the garden","</a>"]},"5":{"1":"gallery.html"},"6":1,"7":{"1":"a","2":"href"},"8":0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Question: "Good link words say where the link goes." |
| 2 (tap_build_code) | sure | taught | Question: "Read the href of each of Shard's links. Then give each one words that say where it goes"; L17 p02: "“Click here” could lead anywhere." |
| 3 (quiz) | sure | taught | L17 p02: "“Bus times” tells you what you get, even if you read nothing else." |
| 4 (tap_build_code) | sure | taught | L16 p04 code `<a href="garden.html">the garden</a>`; L15 p06: "If it starts with \" and ends with ', the browser goes on looking for another \""; L17 p02 on "Click here". |
| 5 (fill_blank_code) | sure | worked out | The file list is in the question. That photographs belong to the gallery comes from the story: L02 p01 "Maple Yard Gallery" / "Photographs of the town in the rain." |
| 6 (quiz) | sure | taught | L17 p06: "The words of a link are a promise, and the file in href keeps it." |
| 7 (fill_blank_code) | sure | taught | L14 p07: "a makes the words a link, and the same letter goes in both tags. href holds the address." |
| 8 (quiz) | sure | worked out | L17 p01 question: "Good link words say where the link goes"; L16 p02: "“The garden” is what people call it, not a file name." Nothing had said outright that a file name makes poor link words. |

## 18-which-part-do-you-mean

```json
{"1":0,"2":{"1":["<h2","id=\"soup\"",">"]},"3":{"1":["id=\"lamp-kit\""],"2":["id=\"bike-kit\""]},"4":{"1":"id","2":"show"},"5":2,"6":{"1":["\""]},"7":{"1":"h3"},"8":2}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Question: "A link can find one part of a page if that part has a name. The attribute id gives it one." |
| 2 (tap_build_code) | sure | taught | Question: "start the tag, give it the id, then close the bracket"; L18 p02 shows `<h2 id="soup">`. |
| 3 (tap_build_code) | sure | taught | Question: "An id has no spaces, so its words are joined with a hyphen. Name each of Orb's headings for its own class." |
| 4 (fill_blank_code) | sure | taught | Question: "the part named show, about the photographs"; L18 p02: "The name is the value of `id`, in the opening tag." |
| 5 (quiz) | sure | taught | L18 p02: "The name is the value of `id` ... In the other heading, soup is only the text that people read." |
| 6 (tap_build_code) | sure | taught | L17 p05: "The file name started with \", so it has to end with \" as well, and not with '." I took the same to hold for an id. |
| 7 (fill_blank_code) | sure | taught | Question: "a heading one level down"; L04 p03: "Watering is a part of helping out, so it goes one level down, to h3." |
| 8 (quiz) | sure | taught | L18 p05: "id is the attribute for a name"; L14 p04: href's value is "the address". |

## 19-straight-to-the-soup

```json
{"1":0,"2":{"1":["<a href=\"","#","soup","\">"]},"3":{"1":["\"#flatbread\""],"2":["\"flatbread\""]},"4":2,"5":{"1":"#rain"},"6":0,"7":{"1":"href","2":"#jobs","3":"id"},"8":1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Question: "In href, the sign # means a part of this page, and the part's id comes after it." |
| 2 (tap_build_code) | sure | taught | Question: "start the tag, add #, then the name, then finish the tag." |
| 3 (tap_build_code) | sure | taught | Question: "Put # and the name in the link, and only the name in the heading"; L19 p03: "The # goes only in the link. The id is soup, with no #." |
| 4 (quiz) | sure | taught | L19 p04: "If no part has the name that a link asks for, pressing the link leaves you where you are." |
| 5 (fill_blank_code) | sure | taught | L19 p04 code `<a href="#flatbread">` with `<h2 id="flatbread">`; "The link asks and the id answers." |
| 6 (quiz) | sure | taught | L19 p01 question: "the sign # means a part of this page." |
| 7 (fill_blank_code) | sure | taught | L19 p06 finished code `<a href="#rain">` / `<h2 id="rain">`. |
| 8 (quiz) | sure | taught | L19 p06: "The name after it must match the id letter for letter, capitals too." |

## 20-one-menu-for-the-whole-site

```json
{"1":2,"2":{"1":["<li>","<a href=\"kitchen.html\">","Kitchen","</a>","</li>"]},"3":{"1":["<ul>"],"2":["</ul>"]},"4":1,"5":{"1":"workshop.html","2":"gallery.html"},"6":{"1":["\""]},"7":{"1":"</a>","2":"</li>","3":"</ul>"},"8":0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | Question: "Each link goes inside an item of its own"; L11 p01 card 5: "Other elements can go inside an `li`." |
| 2 (tap_build_code) | sure | taught | L20 p02: "The item goes round the link"; shown there as `<li><a href="kitchen.html">Kitchen</a></li>`. |
| 3 (tap_build_code) | sure | taught | L09 p01 card 5: "`<ul>` and `</ul>` go round a whole list." |
| 4 (quiz) | sure | taught | L20 p03: "The link was opened last, so it is closed first." |
| 5 (fill_blank_code) | sure | taught | File list in the question; L16 p05: "The name in href must match the file's name letter for letter, with .html at the end." |
| 6 (tap_build_code) | sure | taught | L17 p05: "The file name started with \", so it has to end with \" as well, and not with '." |
| 7 (fill_blank_code) | sure | taught | L20 p03 (as at card 4); L20 p04 finished code ends `</a></li>` then `</ul>`. |
| 8 (quiz) | sure | taught | L17 p06: "The words of a link are a promise, and the file in href keeps it"; L14 p09: without `href` "the words stay plain." |

## 21-chapter-quiz-links

```json
{"1":{"1":"<ul>","2":"<li>","3":"</li>","4":"</ul>"},"2":{"1":["<li>","<a href=\"kitchen.html\">","Kitchen","</a>","</li>"]},"3":{"1":"a","2":"href"},"4":1,"5":1,"6":{"1":"id"},"7":{"1":"#seed-day"},"8":{"1":["\""],"2":["\""]},"9":{"1":"href","2":"workshop.html"},"10":0}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (fill_blank_code) | sure | taught | L20 p04 finished menu; L10 p03 card 10: "If it is just as good, use `<ul>`" (question: "in any order"). |
| 2 (tap_build_code) | sure | taught | L20 p03 finished code `<li><a href="kitchen.html">Kitchen</a></li>`. |
| 3 (fill_blank_code) | sure | taught | L14 p07: "a makes the words a link ... href holds the address." |
| 4 (quiz) | sure | taught | L17 p09: "“Press this link” says only what to do, and `gallery.html` is a name for the browser, not for people." I took a web address to be the same kind of thing as a file name. |
| 5 (quiz) | sure | taught | L20 p02: "Only `li` may stand directly in a list, so the `a` cannot be outside it." |
| 6 (fill_blank_code) | sure | taught | L18 p05: "id is the attribute for a name." |
| 7 (fill_blank_code) | sure | taught | L19 p08: "# and the name, because the part is on this page." |
| 8 (tap_build_code) | sure | taught | L15 p06: "Both ends have the same mark ... If it starts with \" and ends with ', the browser goes on looking for another \"." |
| 9 (fill_blank_code) | sure | taught | Question: "Tools are mended in the workshop" and the file list; L16 p03: "the file name is enough." |
| 10 (quiz) | sure | taught | L19 p07: "`#` leads to a part of the page you are on. `gallery.html` leads to another page of the site, and an address from `https://` leads to another website." |

## pool-links (pool)

Each item was answered from lesson folders 01 to 21 and the item's own words only. No item needed what the app showed for another pool item.

```json
{"1":0,"2":{"1":["<a href=\"https://weather.example\">","the forecast","</a>"]},"3":{"1":"a","2":"href"},"4":2,"5":1,"6":{"1":["\""]},"7":{"1":"\""},"8":2,"9":1,"10":{"1":["<a href=\"","concerts.html","\">"]},"11":{"1":"href","2":"index.html"},"12":0,"13":1,"14":{"1":["Our next concerts"],"2":["Join the choir"]},"15":{"1":"Map of the museum"},"16":2,"17":1,"18":{"1":["<h2","id=\"late-opening\"",">"]},"19":{"1":"id","2":"rye"},"20":2,"21":0,"22":{"1":["\"#tickets\""]},"23":{"1":"#young-swimmers"},"24":1}
```

| Card | How sure | How you got there | What told you, or what was missing |
|---|---|---|---|
| 1 (quiz) | sure | taught | L14 p09: "The address goes after `href=`, and the words go between the tags"; L20 p02: "`href` works on `a`, not on `li`"; L20 p09: "An `a` with no `href` leads nowhere." |
| 2 (tap_build_code) | sure | taught | L14 p06 finished code (the seed swap link inside a sentence); L14 p09: "In `<a=\"https://townbus.example\">` the name `href` is missing, so the words stay plain." |
| 3 (fill_blank_code) | sure | taught | L14 p07: "a makes the words a link, and the same letter goes in both tags. href holds the address." |
| 4 (quiz) | sure | taught | L14 p06: "The link ends after swap, so the rest of the sentence is plain"; L14 p05: "The address is inside the opening tag, so it does not show." |
| 5 (quiz) | sure | taught | L15 p03: "With no second quote mark, the browser took everything after the first one as part of the address, so none of it showed"; L15 p02: "Orb's page has lost its link and the line below it." |
| 6 (tap_build_code) | sure | taught | L17 p05: "The file name started with \", so it has to end with \" as well, and not with '." |
| 7 (multiple_choice_code) | sure | taught | Same words from L17 p05; L14 p03 question: "give the address in quote marks, then close the bracket" (so `>` comes after the mark, and it is already in the code). |
| 8 (quiz) | sure | taught | L15 p08: "One mark starts the address and one of the same kind ends it ... With no first mark, the page looks fine, but the link leads nowhere." |
| 9 (quiz) | sure | taught | L16 p09: "the browser needs the whole name. `gallery` is only part of it, and `https://gallery.html` would be another website." |
| 10 (tap_build_code) | sure | taught | L16 p04 finished code `<a href="garden.html">`; "With https:// in front, the browser would look for a whole website called garden.html." |
| 11 (fill_blank_code) | sure | taught | L16 p05: "The home page of a site is usually kept in a file called index.html"; L16 p07 code `<a href="index.html">Back to Maple Yard</a>`. |
| 12 (quiz) | sure | taught | L16 p03: "The browser looks for garden.html on the same site as the page you are on." |
| 13 (quiz) | sure | taught | L17 p04: "only “seed day” still makes sense when you read the link alone. “Here” and “this page” need the rest of the sentence." |
| 14 (tap_build_code) | sure | taught | L17 p02 question: "Read the href of each of Shard's links. Then give each one words that say where it goes"; L17 p03 finished code. |
| 15 (multiple_choice_code) | sure | taught | L17 p09: "“Press this link” says only what to do, and `gallery.html` is a name for the browser, not for people." |
| 16 (quiz) | sure | taught | L17 p06: "The words of a link are a promise, and the file in href keeps it"; L17 p07: "The words promise another page." |
| 17 (quiz) | sure | taught | L18 p09: "Only `id` gives a part its name. Words between the tags are for people, and `href` says where a link goes, so it does nothing on a heading." |
| 18 (tap_build_code) | sure | taught | L18 p03 finished code `<h2 id="soup">Eat today</h2>`; L18 p09 (as above). |
| 19 (fill_blank_code) | sure | taught | L18 p05: "id is the attribute for a name ... The name must match what the link asks for, letter for letter." |
| 20 (quiz) | sure | taught | L18 p06: "Use a name only once on a page. If two parts share one, a link goes to the first." |
| 21 (quiz) | sure | taught | L19 p09: "`#` and the same name, letter for letter. Without `#`, the browser looks for another page"; L18 p03: "An id is for links to find, not for people to read." |
| 22 (tap_build_code) | sure | taught | L19 p04 finished code `<a href="#flatbread">` with `<h2 id="flatbread">`; L19 p03: "The # goes only in the link." |
| 23 (fill_blank_code) | sure | taught | L19 p06: "# says that it is a part of this page. The name after it must match the id letter for letter"; L21 p08 code `<a href="#seed-day">` for a name with a hyphen. |
| 24 (quiz) | sure | taught | L19 p03: "The # goes only in the link. The id is soup, with no #." |
