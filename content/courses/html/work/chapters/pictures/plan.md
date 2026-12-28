# Chapter 4 plan: Pictures and line breaks (`pictures`)

**The chapter ends when** the learner can put a picture on a page with a source, a size, a caption and the right words for someone who cannot see it, and knows which tags have no closing tag.

**Earlier skills it brings back:**

| Skill | Where |
|---|---|
| `html-paragraphs` | 22 |
| `html-close-elements` | 22, 27 |
| `html-nest-elements` | 27, 28, 29 |
| `html-quote-attributes` | 23, 24, 26, 28, 29 |
| `html-link-own-page` | 28, 29 |
| `html-link-text` | 28 |

**Skills that later work rests on, and the lessons that practise them** (the quiz not counted):

| Skill | Lessons |
|---|---|
| `html-no-closing-tag` | 22, 23 |
| `html-pictures` | 23, 24, 25, 26, 27, 28 |
| `html-picture-words` | 24, 25, 26, 27, 28 |

**Beginner mistakes it deals with or brings back:** a closing tag on an element that has none (22, then 23, 24 and 29), a missing quote mark (23, 24, 26, 28, 29), no `alt`, or one that gives the file name (24, then 25, 26, 28 and 29), tags that cross (27, 28, 29), "click here" (28).

**How the lessons are made.** Every card is a quiz or a puzzle, and the story is in the opening screen. There is no reading screen. Lesson 23 starts with the explainer The Picture Tag (`picture-tag`), which is already in the local Wagtail. No explainer exists for the other lessons.

**What the browser shows.** Each case was opened in Chrome on 2026-12-26, most of them in the lesson screen itself. No other browser was at hand, so the lessons do not describe Chrome's own look, such as its broken-picture sign, as if every browser had it.

- `<br>` starts a new line with no gap. A new line in the code shows as a space.
- `<br></br>` makes two new lines, so an empty line shows. `</br>` alone makes one, so it looks right. It is still a mistake, and no puzzle offers it where the page would look right.
- `</img>` changes nothing on the page. Only quizzes and a title that asks for one tag deal with it.
- With no second quote mark after a file name or after the last value in the tag, the picture and everything below it are gone.
- A picture whose file cannot be found shows its `alt` words. With `alt=""` it shows nothing. Inside a link, the `alt` words are blue and underlined.
- A missing picture with `alt=""` and a size leaves an empty space of that size. This is the only way to see the kept space, and other browsers may not show it.
- A wrong height squashes or stretches the picture.
- `figure` sets the picture and its caption in from the edge, together. With no `</figure>`, the text after it is set in too.

**What the lesson screen cannot show.** The page beside a puzzle shows a picture at once. So the jump of lesson 26 is shown by giving a picture its `src`, which makes it arrive. The right `width` and `height` make no visible difference to a picture that is there. A picture inside a link looks the same as one outside it. What a screen reader says cannot be heard. No card tells the learner to watch for any of these.

**What is tapped and what is typed.** Quote marks are tapped, never typed, because some phones turn a typed one into a curly one. So `alt=""` is always one piece. The words in `alt` and in captions are chosen, never typed, because many wordings are right.

**Picture files,** in `frontend/public/lesson-pictures/`, with width and height in pixels: `flowers.jpg`, `lanterns.jpg`, `sunset.jpg`, `tree.jpg`, `soup.jpg` and `lamp.jpg` (240 by 120), `bike.jpg` (240 by 160), `door.jpg` (120 by 160), `leaves.jpg` (240 by 40), `dots.jpg` (240 by 24). The last six were drawn for this chapter. `boats.jpg`, `bench.jpg` and `stars.jpg` are not there on purpose: they are the pictures that do not arrive.

**Facts about the pages,** which later chapters keep to (bible, rule 12), added to those in the plans for chapters 1 to 3:

- **Home:** the Yard's address is Maple Yard, 12 Mill Lane, Alderbrook. The bus stops at Mill Lane.
- **Kitchen:** tomato soup is in a blue bowl.
- **Gallery:** the side door is blue. Its pictures include paper lanterns at night, by Shard; a sunset over the sea, by a visitor; and flowers, by Joe.
- **Garden:** a round tree on the hill is where volunteers meet. A line of leaves stands between the parts of the page.
- **Workshop:** pictures of a red desk lamp and a red bike. A row of dots stands between its notices.

## Lesson 22: An address on one line

- **New idea:** an element that holds nothing has no closing tag.
- **Goal:** write an element that holds nothing, such as `br`, with one tag, and tell it from elements that need two.
- **Skills:** `html-no-closing-tag`, `html-close-elements`, `html-paragraphs`
- **Needs:** `html-paragraphs` (1), `html-main-heading` (2), `html-close-elements` (3)
- **Scenario:** Alto runs the kitchen at Maple Yard. The Yard's address is on the home page. It was typed on three lines when the site was first put online, years ago, but the page shows it as one: "Maple Yard 12 Mill Lane Alderbrook". The driver who brings the flour read "Maple Yard 12" and went to look for a number 12 inside the Yard. The address must read as one block with its lines close together, as on an envelope, and three paragraphs would leave gaps between them. The learner starts a new line after each part, inside the same paragraph.
- **The change that saves the day:** `<br>` after "Maple Yard" and after "12 Mill Lane".
- **Rule without the story:** a tag that goes round words needs a closing tag. A tag that holds nothing, such as `br`, stands alone.
- **Cards:** 11, about 5 minutes.
  1. Quiz, two options: `br` starts a new line. It goes round no words, so it has no closing tag. Which code starts a new line before "12 Mill Lane"? The other option is one paragraph without it.
  2. Tap, no wrong pieces: "Maple Yard", `<br>`, "12 Mill Lane". First shows the new line. Explanation: `br` is short for break; it holds no words, so there is nothing to close.
  3. Tap: Alto's address, one paragraph on three lines of code, with a gap after each of the first two. One wrong piece: `</p>`, which would end the paragraph. The title says that the lines stay close together, in one paragraph, as on an envelope.
  4. Quiz: how many lines the page shows for `<p>Soup<br>Bread<br>Plum cake</p>`. Seen in card 3.
  5. Tap: the home page's bus notice. One paragraph lacks its end, and one new line is missing. Pieces `<br>` and `</p>`, with `<p>` as the wrong piece. The learner decides which gap needs which.
  6. Quiz: the helper wrote `<br></br>`. What puts it right: take out `</br>`, put words between the two, or change `</br>` to `<br>`? The explanation says that the browser makes a second new line of `</br>`.
  7. Typed: the tag name `br` (gallery page).
  8. Typed: the whole tag, twice (workshop page).
  9. Typed: `</h1>`, `<br>` and `</p>` in one notice (garden page). Carries `html-close-elements`.
  10. Quiz: how many closing tags does `<p>Kitchen<br>Maple Yard<br>12 Mill Lane` still need: one, two or three?
  11. Quiz: which code is right for two lines in one paragraph. Wrong ones: `<br>` with a `</br>` round the words, and `</br>` alone.
- **Used on:** home, gallery, workshop, garden.

## Lesson 23: The empty gallery wall

- **New idea:** `img` shows the picture file named in `src`.
- **Goal:** show a picture from a file.
- **Skills:** `html-pictures`, `html-no-closing-tag`, `html-quote-attributes`, `html-paragraphs`
- **Needs:** `html-no-closing-tag` (22), `html-quote-attributes` (15), `html-link-own-page` (16, for file names), `html-paragraphs` (1), `html-main-heading` (2). Explains `.jpg`.
- **Scenario:** Shard runs the gallery at Maple Yard. Its walls are full of pictures, but her web page has only words, and people who read it ask her what the pictures look like. The learner puts the first pictures up.
- **The change that saves the day:** `<img src="lanterns.jpg">`.
- **Rule without the story:** to show a picture, write one `img` tag and name the picture's file in `src`.
- **Where it comes from:** the owner approved this lesson as a trial (`content/courses/html-picture-trial/`). Its cards are kept, in their order. Changes: the words of chapter 3 (attribute, file name), what lesson 22 taught about closing tags, and card 7, which brings back the missing quote mark. The trial's own files and page stay as they are.
- **Cards:** 12, about 8 minutes.
  1. Concept card: The Picture Tag (`picture-tag`), about two minutes.
  2. Quiz: `img` puts a picture on the page, and `src` in it names the file, which often ends in `.jpg`. Which code shows `tree.jpg`? Wrong ones have the name between two tags, and in a `p`.
  3. Tap: the first picture, from `<img `, `src="lanterns.jpg"` and `>`. One wrong piece: `</img>`. The title asks for one tag that stands alone.
  4. Quiz: what `src` is for.
  5. Typed: the name of the file that shows the sun going down, from three given in the title.
  6. Quiz: what shows when the name in `src` is one letter off. Seen in card 5 while typing, and said there.
  7. Tap: the missing quote mark after `tree.jpg`. The page starts empty. One wrong piece: `'`. Carries `html-quote-attributes`.
  8. Typed: the tag name `img` (garden page).
  9. Typed: `img` and `src` (garden page).
  10. Quiz: which code is right for one picture. Wrong ones have `</img>`. Carries `html-no-closing-tag`.
  11. Typed: `img`, `src`, the file name, and a paragraph below. Carries `html-pictures`.
  12. Quiz: which code shows the tree. Wrong ones have no `src` name, and the wrong file. The explanation says that the picture still needs words, which come next.
- **Used on:** gallery, garden.

## Lesson 24: Tell me what is in it

- **New idea:** `alt` holds words that take the picture's place for someone who cannot see it.
- **Goal:** choose and write `alt` text that says what a picture tells the reader.
- **Skills:** `html-picture-words`, `html-pictures`, `html-quote-attributes`
- **Needs:** `html-pictures` (23), `html-quote-attributes` (15), `html-no-closing-tag` (22). Explains screen reader.
- **Scenario:** Shard runs the gallery at Maple Yard. A visitor who cannot see uses a screen reader, a program that reads a page out loud. At each picture on her page it reads only the name of the file. The visitor writes to ask what the pictures show. The learner gives each picture words.
- **The change that saves the day:** `alt="Three paper lanterns at night"` in the picture's tag. The file name cannot do it, because it does not say what is in the picture.
- **Rule without the story:** in `alt`, write what the picture would tell someone who could see it.
- **Cards:** 12, about 6 minutes.
  1. Quiz, two options: a screen reader reads a picture's words from `alt`. Which tag has words for the picture?
  2. Tap, no wrong pieces: `alt=`, then the words in quote marks, in Shard's picture of the lanterns. Explanation: the page looks the same; `alt` is an attribute, as `src` is; the screen reader reads the words where the picture stands.
  3. Tap: a picture that does not arrive on a slow phone gets its words, and they show in its place. One wrong piece: `href=`. First shows the effect.
  4. Quiz: what the page shows when the picture cannot be loaded: the words, the file name or nothing. Seen in card 3.
  5. Choice, with the picture in view: the words for the flowers. Wrong ones: the file name, and "A nice picture".
  6. Quiz: what `alt` is for: words in place of the picture, a line under it, or the name of its file.
  7. Quiz: an alt should tell people what they need from the picture. The page says "Use this door" over a picture. Which words help most: "The blue side door", "A door on a sunny day" or "door.jpg"? Explanation: people need to know which door to use.
  8. Tap: the missing quote mark at the end of `alt` (garden page). The picture and the line below are gone. One wrong piece: `'`. Carries `html-quote-attributes`.
  9. Typed: the attribute's name `alt` (garden page).
  10. Typed: `src` and `alt`, each before its own value (gallery page).
  11. Typed: `img`, `src` and `alt` (kitchen page). Carries `html-pictures`.
  12. Quiz: which tag gives `tree.jpg` words in its place. Wrong ones have the two values the wrong way round, and the words between two tags.
- **Used on:** gallery, garden, kitchen.

## Lesson 25: Just a line of leaves

- **New idea:** an empty `alt` tells a screen reader to pass over a decoration.
- **Goal:** tell a decoration from a picture that says something, and give the decoration an empty `alt`.
- **Skills:** `html-decoration`, `html-picture-words`, `html-pictures`
- **Needs:** `html-pictures` (23), `html-picture-words` (24), `html-quote-attributes` (15)
- **Scenario:** Joe looks after the garden at Maple Yard. His page has a line of leaves between the jobs, only to make it pretty. The pictures have no `alt`, so the screen reader of one volunteer reads out "leaves.jpg" after every job. It takes long to hear the jobs. The learner makes the leaves silent.
- **The change that saves the day:** `alt=""`. Leaving `alt` out does not do it, and words would only be one more thing to hear.
- **Rule without the story:** if a page says the same without the picture, give the picture `alt=""`. If something would be lost, write words.
- **Cards:** 11, about 5 minutes.
  1. Quiz, two options: a decoration says nothing, so its `alt` is empty: two quote marks with nothing between them. Which tag has an empty `alt`?
  2. Tap, no wrong pieces: `alt=` then `""` in Joe's line of leaves. Explanation: a screen reader now passes over it. With no `alt` at all, it may read out the file name.
  3. Quiz: what a screen reader reads for two jobs with leaves and `alt=""` between them.
  4. Quiz: why leaving `alt` out is not the same. Put in words in card 2.
  5. Quiz: which picture is only decoration: a wavy line between two notices, a map of the way to the Yard, or a photograph of the lamp to bring?
  6. Tap: two pictures on one page, the flowers that are out this week and the leaves. Each gets the `alt` it needs. One wrong piece: `alt="leaves.jpg"`.
  7. Tap: a whole tag for a row of dots (workshop page), from `<img `, `src="dots.jpg" `, `alt=""` and `>`. One wrong piece: `alt="dots.jpg"`.
  8. Quiz: "Meet at this tree" stands above a picture of the tree. Which `alt`: words, empty or the file name? Carries `html-picture-words`.
  9. Typed: the name `alt` before `""` (kitchen page).
  10. Typed: `img`, `src` and `alt` of a decoration (gallery page).
  11. Quiz: which tag makes a screen reader pass over a row of dots. Wrong ones have words, and no `alt`.
- **Used on:** garden, workshop, kitchen, gallery.

## Lesson 26: The page that jumps

- **New idea:** `width` and `height` keep a picture's space before it arrives. (One idea: the size. The two attributes come in one card after the other.)
- **Goal:** give a picture its size, so that the page does not move when it arrives.
- **Skills:** `html-picture-size`, `html-picture-words`, `html-pictures`, `html-quote-attributes`
- **Needs:** `html-pictures` (23), `html-picture-words` (24), `html-decoration` (25), `html-quote-attributes` (15)
- **Scenario:** Orb runs the workshop at Maple Yard. His page has a picture of a lamp at the top and the links to his two classes under it. On a slow phone the words come first and the picture later. When it arrives, everything below moves down, just as people press. Three people pressed "Bike class" and got the lamp class. The learner gives the picture its size.
- **The change that saves the day:** `width="240" height="120"` in the picture's tag.
- **Rule without the story:** give every picture its own width and height in pixels, as plain numbers. The browser then keeps the space free until the picture is there.
- **Cards:** 12, about 6 minutes.
  1. Quiz, two options: `width` says how wide a picture is, in pixels, the tiny dots a screen is made of. Which tag says that the lamp is 240 pixels wide?
  2. Tap, no wrong pieces: `width="240"`, then `height="120"`, which says how high it is, in Orb's picture. Explanation: the picture looks the same. What changes is that the browser knows its size before it arrives, and keeps the space.
  3. Tap: a decoration that has not arrived gets its size, and an empty space opens for it. One wrong piece: `size="240"`. The title gives the order. Explanation: many browsers already show the space.
  4. Tap: a lamp with no size gets its `src`, so it arrives, and the line below it moves down. One wrong piece: `href="lamp.jpg"`. Shows the jump. Carries `html-pictures`.
  5. Quiz: a picture has no size and arrives late. What happens to the text below it?
  6. Choice, with the picture in view: the lanterns are twice as wide as they are high, and `width` is 240. Which `height` keeps their shape: 240, 120 or 60? The page shows each one.
  7. Quiz: when the space is kept empty: while the picture is on its way, after it has arrived, or when someone presses it.
  8. Tap: the missing quote mark after the height. The picture and the links below are gone. One wrong piece: `'`. Carries `html-quote-attributes`.
  9. Typed: the name `height` (gallery page).
  10. Typed: `width` and `height`, before the values that the title describes (workshop page, the bike, 240 wide and 160 high).
  11. Typed: `src`, `alt`, `width` and `height` (kitchen page). Carries `html-picture-words`.
  12. Quiz: a file is 300 pixels wide and 200 high. Which tag keeps its space? Wrong ones have the numbers swapped, and `size="300 200"`.
- **Used on:** workshop, gallery, kitchen.

## Lesson 27: Whose picture is this?

- **New idea:** `figure` holds a picture together with its `figcaption`.
- **Goal:** tie a caption to its picture.
- **Skills:** `html-captions`, `html-nest-elements`, `html-close-elements`, `html-picture-words`
- **Needs:** `html-pictures` (23), `html-picture-words` (24), `html-no-closing-tag` (22), `html-nest-elements` (6), `html-paragraphs` (1), `html-close-elements` (3)
- **Scenario:** Shard runs the gallery at Maple Yard. Her page has pictures by different people, and paragraphs between them that say whose each one is. Nothing shows whether such a line belongs to the picture above it or to the one below. A visitor praised Joe for a sunset he never saw. The learner ties each line to its picture.
- **The change that saves the day:** `<figure>` and `</figure>` round the picture and its line, and `<figcaption>` and `</figcaption>` round the line.
- **Rule without the story:** when words say what a picture is or whose, put them in a `figcaption`, and put a `figure` round both.
- **Cards:** 12, about 7 minutes.
  1. Quiz, two options: `figure` goes round a picture and the words that belong to it. In which code is the picture inside a figure?
  2. Tap, no wrong pieces: the caption, from `<figcaption>`, the words and `</figcaption>`, in a figure that is there. The title says that this tag marks the words as the picture's caption, the line that belongs to it.
  3. Tap: `<figure>` and `</figure>` round a picture and its caption, with a paragraph above and below. One wrong piece: `</figcaption>`. Explanation says what was seen: the two are set in from the edge together, apart from the text round them.
  4. Tap: two figures, each with the caption that fits its picture. One wrong piece: a caption for a picture that is not on the page.
  5. Quiz: where in the figure the words "Flowers, by Joe" show on the page: under the picture, in place of the picture, or nowhere?
  6. Quiz: every visitor should read who made the picture. Where does it go: in `figcaption`, in `alt` or in `src`? Explanation: a caption is for everyone, `alt` for those who cannot see the picture.
  7. Quiz: which code closes in the right order. Wrong ones cross, and leave the caption open. Carries `html-nest-elements`.
  8. Typed: the tag name `figcaption`, once for both tags.
  9. Typed: the tag name `figure`, once for both tags, and `alt` of the picture in it (garden page).
  10. Typed: the closing tags at the end of a figure: `</figcaption>` and `</figure>` (workshop page). Carries `html-close-elements`.
  11. Typed: `figure` and `figcaption`, each once for both tags (kitchen page).
  12. Quiz: which code ties the caption "The old tree" to its picture. Wrong ones have the caption after the figure, and the words in `alt` only.
- **Used on:** gallery, garden, workshop, kitchen.

## Lesson 28: Press the picture

- **New idea:** none. It joins a picture, its words and a link.
- **Goal:** make a picture a link, with an `alt` that says where the link goes.
- **Skills:** `html-pictures`, `html-picture-words`, `html-link-own-page`, `html-link-text`, `html-nest-elements`, `html-quote-attributes`
- **Needs:** `html-pictures` (23), `html-picture-words` (24), `html-no-closing-tag` (22), `html-link-own-page` (16), `html-link-text` (17), `html-decoration` (25), `html-nest-elements` (6), `html-close-elements` (3), `html-quote-attributes` (15), `html-paragraphs` (1)
- **Scenario:** Alto runs the kitchen at Maple Yard. The home page, which all four share, now has a picture of his soup. Hungry people press it, because on other sites a picture like that takes them somewhere. Here nothing happens, and some give up. Someone who listens to the page hears only what is in the bowl, not that the picture is the way to the kitchen. The learner makes the picture lead to the kitchen page, and makes its words say so.
- **The change that saves the day:** `<a href="kitchen.html">` and `</a>` round the picture, and `alt="The kitchen"`.
- **Rule without the story:** to make a picture a link, put it between the link's two tags. Its `alt` is then the link's words, so it says where the link goes.
- **Cards:** 12, about 6 minutes.
  1. Quiz: a link goes round what people press, and that can be a picture. Which code makes the soup a link? Wrong ones have `href` in the `img`, and the picture after the link. Carries `html-link-own-page`.
  2. Tap: `<a href="kitchen.html">` and `</a>` round the picture, and `alt="The kitchen"` in it. Two wrong pieces: `</img>`, and the words for what is in the bowl. Carries `html-nest-elements`.
  3. Tap: a picture in a link does not arrive on a slow phone. It gets its words, and they show as the link. One wrong piece: `""`. Explanation: the `alt` is the link's words; an empty one would leave nothing to press.
  4. Quiz: a picture of flowers leads to the garden page. Which `alt` suits it: "The garden", "Three flowers" or "Click here"? Carries `html-link-text`.
  5. Quiz: a picture in a link has `alt=""`. What does someone with a screen reader miss: where the link goes, how big the picture is, or who made it? Put in words in card 3. Carries `html-picture-words`.
  6. Quiz: which code closes in the right order, in a paragraph with a picture link. Carries `html-nest-elements`.
  7. Tap: the missing quote mark after the file name in `href`. One wrong piece: `'`. Carries `html-quote-attributes`.
  8. Typed: `href` and the file name that fits a picture of a lamp whose `alt` is "The workshop". Carries `html-link-own-page`.
  9. Typed: `src` and `alt` inside a finished link (gallery). Carries `html-pictures`.
  10. Typed: the closing tags that are still open after a picture: `</a>` and `</p>`. Carries `html-nest-elements`.
  11. Typed: `a`, `href`, `img`, `src` and `alt` (kitchen page, to the garden). Carries `html-pictures`.
  12. Quiz: which picture link to the workshop page is right. Wrong ones have an `alt` that names the file, and an `href` that names the picture. Carries `html-picture-words`.
- **Used on:** home, kitchen.

## Lesson 29: Chapter quiz: Pictures and line breaks

- **New idea:** none. It checks the six skills of the chapter.
- **Goal:** complete and mend pictures with their words, sizes and captions, and find a closing tag that should not be there.
- **Skills:** the six of this chapter, `html-quote-attributes`, `html-nest-elements`, `html-link-own-page`
- **Needs:** lessons 22 to 28, and `html-quote-attributes` (15), `html-nest-elements` (6), `html-link-own-page` (16), `html-paragraphs` (1), `html-close-elements` (3)
- **Scenario:** Orb runs the workshop at Maple Yard. The helper has started to put pictures on his page, and left them half done: some lack words, one lacks its size, and one line has a tag too many. People cannot tell which lamp to bring, and those who listen to the page hear file names. The learner finishes the page from top to bottom.
- **The change that saves the day:** a page whose pictures load, say what they show, keep their space and carry their captions.
- **Rule without the story:** none new.
- **Cards:** 14, about 8 minutes.
  1. Typed: the tag that starts a new line, twice, in the workshop's address. Carries `html-no-closing-tag`.
  2. Quiz: which tag should go from a notice with `<br></br>` in it. Carries `html-no-closing-tag`.
  3. Typed: `img` and `src` of the lamp. Carries `html-pictures`.
  4. Tap: the missing quote mark after `bike.jpg`. One wrong piece: `'`. Carries `html-quote-attributes`.
  5. Quiz: the page says "Bring a lamp like this one" over a picture. Which `alt` helps most? Carries `html-picture-words`.
  6. Typed: the attribute that holds a picture's words. Carries `html-picture-words`.
  7. Tap: a row of dots between two notices gets the `alt` it needs. Two wrong pieces: `alt="dots.jpg"` and `alt="A row of dots"`. Carries `html-decoration`.
  8. Quiz: which of three pictures on the page should have an empty `alt`. Carries `html-decoration`.
  9. Typed: `width` and `height` of the bike. Carries `html-picture-size`.
  10. Quiz: what goes wrong for people when a picture has no size. Carries `html-picture-size`.
  11. Tap: a whole caption and the end of its figure, from `<figcaption>`, the words, `</figcaption>` and `</figure>`. One wrong piece: `</img>`. Carries `html-nest-elements`.
  12. Typed: `figure` and `figcaption`, each once for both tags. Carries `html-captions`.
  13. Typed: `href` and the file name that make a picture lead to the gallery page. Carries `html-link-own-page`.
  14. Quiz: which code ties a caption to the picture of the bike. Carries `html-captions`.
- **Used on:** the workshop page. The skills were used on the other pages in lessons 22 to 28.

| Skill | Checked by |
|---|---|
| `html-no-closing-tag` | cards 1 and 2 |
| `html-pictures` | card 3 |
| `html-picture-words` | cards 5 and 6 |
| `html-decoration` | cards 7 and 8 |
| `html-picture-size` | cards 9 and 10 |
| `html-captions` | cards 12 and 14 |
| `html-quote-attributes` | card 4 |
| `html-nest-elements` | card 11 |
| `html-link-own-page` | card 13 |

Practised together: cards 11 and 12 put a picture with its words into a figure with a caption, and card 13 puts one into a link.

## Videos: the last step

They are made after the owner's yes to the lessons, from the finished words. Nothing about their content is planned here.

| Video | For | State |
|---|---|---|
| Intro | Lesson 22 | approved |
| Intro | Lesson 23 | approved |
| Intro | Lesson 24 | approved |
| Intro | Lesson 25 | approved |
| Intro | Lesson 26 | approved |
| Intro | Lesson 27 | approved |
| Intro | Lesson 28 | approved |
| Chapter film, after the quiz | The chapter | approved |
| Recap with the last question | Lesson 22 | approved |
| Recap with the last question | Lesson 23 | not made |
| Recap with the last question | Lesson 24 | approved |
| Recap with the last question | Lesson 25 | approved |
| Recap with the last question | Lesson 26 | approved |
| Recap with the last question | Lesson 27 | not made |
| Recap with the last question | Lesson 28 | not made |

Lesson 23 already opens with a two-minute explainer. The owner chose to give it an intro as well (2026-12-27).
