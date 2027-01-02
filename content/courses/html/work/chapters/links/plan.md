# Chapter 3 plan: Links (`links`)

**Shortened on 2027-01-01** for the owner's notes 1 to 3. The card lists below are the lessons as first written, and their numbers are the old ones. Each lesson has a line "Now" with the cards that are left, in their order; `reshape.md` has the reason for every card. The tables of skills below count the old cards: `reshape.md`, "Checked across the chapter", has them as they are now.

**The chapter ends when** the learner can build a page's menu, with links to other pages, other sites and parts of a page.

**Earlier skills it brings back:**

| Skill | Where |
|---|---|
| `html-paragraphs` | none since 2027-01-01: its one card, lesson 14's card 10, had four typed gaps |
| `html-close-elements` | 14, 15 (an `a` with no closing tag), 20 |
| `html-nest-elements` | 14, 20, 21 |
| `html-section-headings` | 18 |
| `html-bulleted-list` | 20, 21 |
| `html-list-items` | 20, 21 |

**Skills that later work rests on, and the lessons that practise them** (the quiz not counted):

| Skill | Lessons |
|---|---|
| `html-link-other-site` | 14, 16, 17 |
| `html-quote-attributes` | 15, 17, 18, 20 |
| `html-link-own-page` | 16, 17, 20 |
| `html-name-a-part` | 18, 19 |

**Beginner mistakes it deals with or brings back:** a missing quote mark (15, then 17, 18, 20 and 21), a missing closing tag (14), "click here" (17, then 21), tags that cross (20, 21), something in a list outside an item (20), a heading level skipped (18).

**How the lessons are made.** They follow the owner's ruling of 2026-12-23: the story is in the lesson's opening screen, and every card is a quiz or a puzzle. There is no reading screen. No explainer about links exists, so no lesson starts with one.

**What the browser shows.** Each case was opened in Chrome on 2026-12-26, and the lessons say only what was seen there:

- The words inside `a` with an `href` are blue and underlined. The address does not show. With no `href`, or with the address straight after `a` (`<a="…">`), they are ordinary words.
- With no `</a>`, the link goes on through the paragraphs after it.
- With no second quote mark, everything after the first one is taken as part of the address, up to the next quote mark of the same kind. If there is none, the rest of the page is gone. In a menu, the item is gone and the next one leads to the wrong place.
- A value that starts with `"` and ends with `'` does the same as one with no second quote mark.
- With no first quote mark, the page looks right, but the address has a stray quote mark at its end.
- Single quote marks, and none at all, also work. No lesson says that they do not, and none marks a pair of single ones wrong.
- An `id` does not show. With no second quote mark, the heading and what follows are gone.
- A link to `#soup` goes to the element with `id="soup"`. It goes nowhere if the `id` is `#soup`, if the capitals differ, or if no element has that `id`. If two elements have it, the browser goes to the first.

**What the lesson screen cannot show.** The page beside a puzzle shows that words are a link, but pressing them only picks them out. Where a link leads is never seen there. So no puzzle tells the learner to watch for it, and quizzes ask it as "where does this lead?", never as "what does the page show?".

**Typing quote marks.** The learner taps quote marks and never types them, because some phones and computers turn a typed one into a curly one, which is not the same sign. Typed gaps sit inside quote marks that are already there.

**Facts about the pages,** which later chapters keep to (bible, rule 12), added to those in the plans for chapters 1 and 2:

- **Files:** `index.html` (home), `kitchen.html`, `workshop.html`, `gallery.html`, `garden.html`.
- **Other sites,** all made up, with addresses that belong to nobody: the seed swap, `https://seedswap.example`; the lamp shop, `https://lampshop.example`; the town's bus times, `https://townbus.example`.
- **Kitchen:** the beans in the soup come from the Yard's garden. The page has a part for today's soup (`soup`), one for opening times (`opening-times`) and one for the flatbread recipe (`flatbread`).
- **Workshop:** the parts about the two classes each have a heading "What to bring", named `lamp-kit` and `bike-kit`. For the lamp class, people buy their own new bulb.
- **Garden:** volunteers order seeds at the seed swap. The page has a part for seed day (`seed-day`).

## Lesson 14: An address nobody can press

- **New idea:** an `a` element with an `href` turns words into a link.
- **Goal:** turn words into a link to another website.
- **Skills:** `html-link-other-site`, `html-close-elements`, `html-paragraphs`
- **Needs:** `html-paragraphs` (1), `html-close-elements` (3), `html-nest-elements` (6). Explains attribute.
- **Scenario:** Joe looks after the garden at Maple Yard. His page asks volunteers to order their seeds from the seed swap, which has its own website, and gives its address as plain text. Nobody can press it. People type it out by hand, slip on a letter and end up nowhere. The learner makes it a link.
- **The change that saves the day:** `<a href="https://seedswap.example">` and `</a>` round the words "seed swap".
- **Rule without the story:** put `a` round the words that people should press, and the address in `href`.
- **Now:** cards 1, 2, 3, 4, 5, 7, 9, 11: 8 cards, about 4 minutes.
- **Cards:** 11, about 5 minutes.
  1. Quiz, two options: `a` turns words into a link, and `href` in its opening tag holds the address. Which code is a link to the seed swap? The other option is the address in a paragraph.
  2. Tap, no wrong pieces: the opening tag with the address, the words "Seed swap", the closing tag. First shows what a link looks like. Explanation: the words are blue and underlined, and the address does not show.
  3. Tap, no wrong pieces: the opening tag alone, from `<a `, `href=`, the address in its quote marks, and `>`. Explanation: `href` is an attribute, a piece of extra information in an opening tag: a name, an equals sign and a value in quote marks.
  4. Quiz: what the page shows for a link: its words, its address, or both. Seen in card 2.
  5. Tap: Joe's sentence, with the opening tag before "seed swap" and `</a>` after it. One wrong piece: `</p>`, which would end the paragraph. Not `<a>`: a browser ends an open link at the next `<a>`, so that piece would work.
  6. Quiz: what `href` is for: where the link goes, which words show, or how big they are.
  7. Tap: on the home page everything after "Bus times" is part of the link, and the learner puts in what ends it. One wrong piece: `</p>`, for the same reason as in card 5. Explanation says what was seen. Carries `html-close-elements`.
  8. Typed: the attribute's name (workshop page, the lamp shop).
  9. Typed: the tag name, once for both tags, and the attribute's name (gallery page, bus times).
  10. Typed: Joe's second notice: `<p>`, the attribute's name, `</a>` and `</p>`. Carries `html-paragraphs`.
  11. Quiz: which code makes the words "Bus times" a link. Wrong ones have no `href` name (`<a="…">`), and have the words and the address the wrong way round.
- **Used on:** garden, home, workshop, gallery.

## Lesson 15: The link that vanished

- **New idea:** a missing quote mark makes the browser swallow what follows.
- **Goal:** find and mend a missing or mismatched quote mark round an attribute's value.
- **Skills:** `html-quote-attributes`, `html-link-other-site`
- **Needs:** `html-link-other-site` (14), `html-close-elements` (3), `html-paragraphs` (1)
- **Scenario:** Orb runs the workshop at Maple Yard. His page says "Buy a bulb at the lamp shop" with a link, and under it "Bring it on Tuesday". The helper who types up the pages left out one quote mark. Now the page stops after "Buy a bulb at the", so people come to the lamp class with no bulb. The learner puts the mark back.
- **The change that saves the day:** the second `"`, after the address.
- **Rule without the story:** a value starts and ends with the same quote mark. If part of a page is gone, look for a missing one just before the gap.
- **Now:** cards 1, 2, 7, 4, 5, 6, 10, 11: 8 cards, about 4 minutes.
- **Cards:** 11, about 5 minutes.
  1. Quiz, two options: an address in a tag sits between two quote marks. Which tag has both?
  2. Tap, one piece: the missing `"` in Orb's link. The page starts cut off and comes back. Explanation: with no second mark, the browser took everything that followed as part of the address.
  3. Quiz: what the page shows for two short paragraphs, the first with a link that has no second quote mark. Seen in card 2.
  4. Tap: the missing first quote mark (home page). The title says that the page looks right but the link does not work. Explanation: the mark left at the end became part of the address.
  5. Tap: both quote marks of a link (gallery page). One wrong piece: `'`. Explanation: the two must be the same kind.
  6. Quiz: a value starts with `"`. Which sign ends it: `"`, `'` or `>`?
  7. Quiz: a page stops after "See the". Which code did it? One option has no second quote mark. The others are sound, one of them with no paragraph tag round it.
  8. Tap: all four quote marks of two links (garden page). One wrong piece: `'`.
  9. Typed: the tag name, once for both tags, and `href`, with the quote marks given (workshop page). Carries `html-link-other-site`.
  10. Quiz: the end of a page is gone. Where is the mistake: in the tag just after the last words that show, in the tag on the last line, or in the tag at the start?
  11. Quiz: which opening tag is right. Wrong ones have no second mark, and no first mark.
- **Used on:** workshop, gallery, home, garden.

## Lesson 16: Next door on the same site

- **New idea:** a file name in `href` leads to another page of the same site.
- **Goal:** link to another page of the same site by its file name.
- **Skills:** `html-link-own-page`, `html-quote-attributes`, `html-link-other-site`
- **Needs:** `html-link-other-site` (14), `html-quote-attributes` (15). Explains file name and `.html`.
- **Scenario:** Alto runs the kitchen at Maple Yard. His page says that the beans in the soup come from the Yard's garden, with a link to the garden page. The helper who types up the pages copied a link to another website and put the garden page in it, so pressing it brings up an error. People who would like to help with the beans give up. The learner makes the link lead next door.
- **The change that saves the day:** `garden.html` in `href`, with no `https://` before it. With `https://`, the browser looks for a whole website called garden.html, and there is none.
- **Rule without the story:** for a page of your own site, `href` holds its file name. For another website, it holds the whole address, from `https://`.
- **Now:** cards 1, 2, 4, 7, 8, 10, 11, 12: 8 cards, about 4 minutes.
- **Cards:** 12, about 6 minutes.
  1. Quiz, two options: each page of a site is kept in a file, and the file's name ends in `.html`. Which is the file name of the garden page: `garden.html`, or The garden?
  2. Tap, no wrong pieces: the opening tag with `garden.html`, the words, the closing tag. Explanation: the browser looks for that file on the same site, so the name is enough.
  3. Quiz: where `<a href="workshop.html">Mend a lamp</a>` leads: another page of the same site, another website about lamps, or the page that the link is on.
  4. Tap: Alto's link, from `<a href="`, `garden.html` and `">`. One wrong piece: `https://`. Explanation: what the browser does with `https://garden.html`.
  5. Quiz: where the browser looks for `https://kitchen.html`: for another website, on the same site, or nowhere, because it is not a link. Put in words in card 4.
  6. Tap: the missing quote mark after `gallery.html` (kitchen page). One wrong piece: `'`. Carries `html-quote-attributes`.
  7. Typed: the file name that fits the words of a link, with the site's files named in the title (home page, to the workshop).
  8. Quiz: the home page is usually in a file called `index.html`. Which link leads to it? Wrong ones: `home.html`, `https://index.html`.
  9. Typed: `href` and the file name (workshop page, to the kitchen).
  10. Typed: the tag name, `href` and the home page's file name, which the card does not give (garden page).
  11. Quiz: a page links to the lamp shop, which is another website. Which `href` is right? Wrong ones have no `https://`, and name a file. Carries `html-link-other-site`.
  12. Quiz: which code links to the gallery page of the same site, on a site where a link must give the whole file name. Wrong ones: `gallery` with no `.html`, and `https://gallery.html`.
- **Used on:** kitchen, home, workshop, garden.

## Lesson 17: Click here for what?

- **New idea:** a link's words should say where it goes, even when read alone.
- **Goal:** choose link words that say where the link goes.
- **Skills:** `html-link-text`, `html-link-own-page`, `html-link-other-site`, `html-quote-attributes`
- **Needs:** `html-link-other-site` (14), `html-quote-attributes` (15), `html-link-own-page` (16)
- **Scenario:** Shard runs the gallery at Maple Yard. Her page ends with two links, one to the kitchen for soup and one to the town's bus times. Both say "click here". Links stand out, so people look at those words and skip the rest. A visitor in a hurry for the bus pressed the first one and got the soup. The learner gives each link words of its own.
- **The change that saves the day:** "Soup in the kitchen" and "Bus times" as the words of the links. The addresses were right all along.
- **Rule without the story:** read the link's words alone. If you cannot tell where it goes, change them.
- **Now:** cards 1, 2, 4, 5, 6, 8, 10, 9, 11: 9 cards, about 5 minutes.
- **Cards:** 11, about 6 minutes.
  1. Quiz, two options: links stand out, so many people read only them. Which words say where a link goes: "Click here", or "Bus times"?
  2. Tap: the words of Shard's two links, chosen by where each one leads. One wrong piece: "Click here".
  3. Quiz: someone reads only the links of a page. Which three links tell them what they can get? Wrong sets: "Here, Here, Here" and "More, Next, This page".
  4. Quiz: which words suit a link to the bus times: the bare address, "Bus times", or "This website". Explanation: an address is long to read and does not say what is there.
  5. Quiz: which words of a sentence about seed day to put in the link, shown as three codes. Wrong ones link "here" and "this page".
  6. Tap: a whole link to the garden page, from `<a href="`, `garden.html`, `">`, "Jobs in the garden" and `</a>` (home page). Two wrong pieces: "Click here" and `'>`. Carries `html-quote-attributes`.
  7. Quiz: a page has two links that both say "Opening times", one for the kitchen and one for the gallery. What helps: naming the place in each, making both "click here", or putting them on two lines?
  8. Typed: the file name that keeps the promise of the words "Mend a lamp in the workshop" (kitchen page). Carries `html-link-own-page`.
  9. Typed: the tag name, once for both tags, and `href` of a link to the seed swap whose words are given (garden page). Carries `html-link-other-site`.
  10. Quiz: the words are "Today's soup", and the link leads to the workshop page. What is wrong: the words promise another page, the words are too short, or nothing?
  11. Quiz: which words suit a link to the gallery page on the home page. Wrong ones: "Press this link" and "gallery.html".
- **Used on:** gallery, home, garden, kitchen.

## Lesson 18: Which part do you mean?

- **New idea:** an `id` gives one element on the page a name of its own.
- **Goal:** give one element on a page a name that a link can ask for.
- **Skills:** `html-name-a-part`, `html-quote-attributes`, `html-section-headings`
- **Needs:** `html-quote-attributes` (15), `html-section-headings` (4), `html-close-elements` (3)
- **Scenario:** Orb runs the workshop at Maple Yard. His page has two parts called "What to bring", one for the lamp class and one for the bike class. The email that each class gets has a link that asks for one part by name, `lamp-kit` or `bike-kit`. No part of the page has either name, so both links open the top of the page. Bike people read the first list they meet and bring a lamp. The learner names the two parts.
- **The change that saves the day:** `id="lamp-kit"` and `id="bike-kit"`, each in the opening tag of the right heading. The words of the headings cannot do it, because they are the same. The links in the emails are finished, and the next lesson shows how one is written.
- **Rule without the story:** when a link has to find one part of a page, give that part an `id`: one word, or words joined by a hyphen, used once on the page.
- **Now:** cards 1, 2, 4, 10, 5, 7, 9, 11: 8 cards, about 4 minutes.
- **Cards:** 11, about 6 minutes.
  1. Quiz, two options: `id` is an attribute that gives one element a name, so that a link can find it. Which heading is named `soup`? The other option has soup as its words.
  2. Tap, no wrong pieces: `<h2 `, `id="soup"`, `>` before "Eat today" (kitchen page). Explanation: the page looks the same, because the name is for links and not for readers.
  3. Quiz: what the page shows for `<h2 id="frames">For sale</h2>`: "For sale", "frames", or both. Seen in card 2.
  4. Tap: Orb's two headings, each with its own `id`. One wrong piece: `id="bike kit"`. Explanation: a name has no spaces.
  5. Quiz: a link asks for the part named `bike-kit`. Which of three headings does it find? The code gives each heading an `id` that differs from its words. Explanation adds that a name is used once on a page, and that a link goes to the first of two.
  6. Quiz: two headings on a page both have `id="kit"`. What does a link that asks for `kit` do: go to the first, go to the second, or show both? Put in words in card 5.
  7. Tap: the missing quote mark in an `id` (gallery page), which hides the heading and all below it. One wrong piece: `'`. Carries `html-quote-attributes`.
  8. Typed: the attribute's name (kitchen page, opening times).
  9. Typed: the level of a heading that has an `id`, once for both tags, for a part of an `h2` part (garden page). Carries `html-section-headings`.
  10. Typed: the attribute's name and the value. The title gives two names that a link may ask for and says which part each is for, so the learner picks by the heading (gallery page).
  11. Quiz: which heading can a link find by the name `seed-day`. Wrong ones have the name as their words, and in an attribute called `name`.
- **Used on:** workshop, kitchen, gallery, garden.

## Lesson 19: Straight to the soup

- **New idea:** `#` and an `id` in `href` lead to that part of the page.
- **Goal:** link to a part of the page by its `id`.
- **Skills:** `html-link-to-part`, `html-name-a-part`, `html-quote-attributes`, `html-link-other-site`, `html-link-text`
- **Needs:** `html-name-a-part` (18), `html-link-other-site` (14), `html-quote-attributes` (15), `html-link-own-page` (16), `html-link-text` (17), `html-section-headings` (4)
- **Scenario:** Alto runs the kitchen at Maple Yard. His page has grown long: a welcome, the opening times, a recipe, and today's soup near the end. Some people come for the soup and some for the times, so no order suits everybody. On a phone, people give up before they reach the soup, and ask at the door. The learner puts links at the top that go straight to each part.
- **The change that saves the day:** `href="#soup"` in a link at the top, and `id="soup"` on the heading.
- **Rule without the story:** to lead to a part of the same page, write `#` and that part's `id` in `href`. The `#` is only in the link.
- **Now:** cards 1, 2, 4, 5, 7, 8, 12, 13: 8 cards, about 4 minutes.
- **Cards:** 13, about 7 minutes.
  1. Quiz, two options: in `href`, `#` means "the part of this page with this id". Which link leads to the part named `soup`: `#soup`, or `soup.html`?
  2. Tap, no wrong pieces: `<a href="`, `#`, `soup`, `">` before "Today's soup", with the heading and its `id` below. Explanation: `#` is in the link and not in the `id`.
  3. Quiz: where `#opening-times` leads: to `<h2 id="opening-times">`, to `<h2>opening-times</h2>`, or to `<h2 id="#opening-times">`.
  4. Tap: both ends of a link: `"#flatbread"` in `href` and `"flatbread"` in `id`. One wrong piece: `"flatbread.html"`. Explanation: if no part has that `id`, pressing the link goes nowhere.
  5. Quiz: a link has `#cakes`, and no element has that `id`. What happens on pressing it: the page stays where it is, another page opens, or a new part called cakes appears? Put in words in card 4.
  6. Tap: the missing quote mark after `#lamp-kit` (workshop page). One wrong piece: `'`. Carries `html-quote-attributes`.
  7. Typed: the value of `href`, `#` and name, with the `id` in the code below (gallery page). The hint says that the name must match letter for letter, capitals too.
  8. Quiz: which of three `href` values stays on the page you are on: a file name, `#seed-day`, or an address.
  9. Typed: the tag name, once for both tags, and `href` of a link to the bus times (home page). Carries `html-link-other-site`.
  10. Quiz: which words suit a link to the opening times part: "Click here", "Opening times" or "#opening-times". Carries `html-link-text`.
  11. Typed: `href` and its value in the link, and the name `id` in the heading it leads to (garden page). Carries `html-link-to-part`.
  12. Typed: the `id`'s value, so that a finished link finds its part (kitchen page). Carries `html-name-a-part`.
  13. Quiz: a heading has `id="seed-day"`. Which link finds it: `#seed-day`, `seed-day` or `#Seed-Day`?
- **Used on:** kitchen, workshop, gallery, garden, home.

## Lesson 20: One menu for the whole site

- **New idea:** none. It joins a list, links to the site's pages and good link words into a menu.
- **Goal:** build a menu that leads to every page of a site.
- **Skills:** `html-list-items`, `html-bulleted-list`, `html-nest-elements`, `html-link-own-page`, `html-link-text`, `html-quote-attributes`
- **Needs:** `html-bulleted-list` (9), `html-list-items` (11), `html-nest-elements` (6), `html-close-elements` (3), `html-link-own-page` (16), `html-link-text` (17), `html-quote-attributes` (15)
- **Scenario:** Shard runs the gallery at Maple Yard. People arrive on her page from a link that a friend sent, look at the photographs and leave. The page mentions the kitchen in one line near its end, and nothing on it says that the site has a workshop and a garden too. A visitor with a broken lamp at home never learns that they could mend it two doors away. The learner builds a menu, and the same menu goes on all five pages.
- **The change that saves the day:** a `ul` with an `li` for each page, and in each `li` a link with that page's file name and its name as the words.
- **Rule without the story:** a site's menu is a list with one link for each page. The same list goes on every page.
- **Now:** cards 1, 2, 3, 4, 8, 5, 10, 12: 8 cards, about 4 minutes.
- **Cards:** 12, about 7 minutes.
  1. Quiz: a menu is a list with a link in each item. Which code is one item? Wrong ones put the `li` inside the `a`, and give the `li` an `href`. Carries `html-list-items`.
  2. Tap, no wrong pieces: the kitchen's item: `<li>`, the opening tag of the link, "Kitchen", `</a>`, `</li>`. Carries `html-nest-elements`.
  3. Tap: `<ul>` and `</ul>` round two finished items. One wrong piece: `<li>`, which is for one item and not for the whole list. Carries `html-bulleted-list`.
  4. Quiz: in which item do the tags close in the right order. Wrong ones cross, and leave the link open. Carries `html-nest-elements`.
  5. Tap: the missing quote mark in a menu of three. The kitchen is gone from it, and the next link leads to the wrong place. One wrong piece: `'`. Carries `html-quote-attributes`.
  6. Quiz: which words suit the workshop's link in the menu: "Click here", "Workshop" or "workshop.html". Carries `html-link-text`.
  7. Tap: what stands directly in the menu without an item: the garden's link gets `<li>` and `</li>`. One wrong piece: `<p>`. Carries `html-list-items`.
  8. Typed: two file names that fit the words of their links. Carries `html-link-own-page`.
  9. Typed: `href` and the home page's file name, which the card does not give. Carries `html-link-own-page`.
  10. Typed: the closing tags at the end of a menu's one item and of the menu, in the order they are still open: `</a>`, `</li>`, `</ul>`. Carries `html-nest-elements`.
  11. Typed: a new menu's first item, whole but for its quote marks: `<li>`, the tag name, `href`, the file name, `</a>` and `</li>`. Carries `html-link-own-page`.
  12. Quiz: which item is right for the garden page. Wrong ones have no `href`, and lead to another page. Carries `html-link-own-page`.
- **Used on:** the menu, which is on all five pages. Card 1 to 5 show it on the gallery page, and the later ones on the home, workshop and garden pages.

## Lesson 21: Chapter quiz: Links

- **New idea:** none. It checks the six skills of the chapter.
- **Goal:** complete and mend links to other sites, other pages and parts of a page, and a menu.
- **Skills:** the six of this chapter, `html-bulleted-list`, `html-list-items`, `html-nest-elements`
- **Needs:** lessons 14 to 20, and `html-bulleted-list` (9), `html-list-items` (11), `html-nest-elements` (6), `html-close-elements` (3)
- **Scenario:** Joe looks after the garden at Maple Yard. His page has been typed up afresh for spring, and its links came out half done: some are plain words, some have a slip by the helper in them, and the menu is not finished. New volunteers cannot get from the page to anything it mentions. The learner puts its links right from top to bottom.
- **The change that saves the day:** a finished menu, and links that lead to the seed swap, to the workshop page and to seed day.
- **Rule without the story:** none new.
- **Now:** cards 1, 2, 4, 9, 3, 10, 11, 6, 7, 13: 10 cards, about 6 minutes.
- **Cards:** 13, about 8 minutes.
  1. Typed: the tags `<ul>` and `</ul>` round the menu, and `<li>` and `</li>` round its last link. Carries `html-bulleted-list`.
  2. Tap: a menu item for the kitchen, with its link, from its pieces. One wrong piece: `</ul>`. Carries `html-nest-elements`.
  3. Quiz: which code puts the workshop in the menu as an item. Carries `html-list-items`.
  4. Typed: the tag name, once for both tags, and `href` of the link to the seed swap. Carries `html-link-other-site`.
  5. Quiz: reads a paragraph with a link that has no second quote mark, and one after it, and says what the page shows. Carries `html-quote-attributes`.
  6. Tap: both quote marks of a link. One wrong piece: `'`. Carries `html-quote-attributes`.
  7. Typed: `href` and the file name of the workshop page. Carries `html-link-own-page`.
  8. Quiz: a link to the kitchen page brings up an error. Which `href` is right? Wrong ones: `https://kitchen.html`, `kitchen`. Carries `html-link-own-page`.
  9. Quiz: which words suit a link to the seed swap. Carries `html-link-text`.
  10. Typed: the attribute that names the seed day part. Carries `html-name-a-part`.
  11. Typed: the value of the link that leads to seed day, with the `id` in the code below. Carries `html-link-to-part`.
  12. Quiz: two parts have the same `id`. Which change lets a link find the second one? Carries `html-name-a-part`.
  13. Quiz: a page has three links: an address, a file name and `#` with a name. Which one leads to a part of the same page? Carries `html-link-to-part`.
- **Used on:** the garden page. The skills were used on the other pages in lessons 14 to 20.

| Skill | Checked by |
|---|---|
| `html-link-other-site` | card 4 |
| `html-quote-attributes` | cards 5 and 6 |
| `html-link-own-page` | cards 7 and 8 |
| `html-link-text` | card 9 |
| `html-name-a-part` | cards 10 and 12 |
| `html-link-to-part` | cards 11 and 13 |
| `html-bulleted-list` | card 1 |
| `html-list-items` | card 3 |
| `html-nest-elements` | card 2 |

Practised together: card 1 puts links in items and items in a list, card 2 builds a link inside an item, and card 11 joins a link to the part that card 10 named.

## Videos: the last step

Added at the owner's word on 2026-12-26. The videos are made at the end, when the owner has said yes to the lessons, so that they have the finished content to work with. Chapters 1 and 2 are the model.

| Order | Video | For | Where it plays |
|---|---|---|---|
| 1 | Intro, about a minute | Lessons 14 to 20, one each | After the opening card |
| 2 | Chapter video | The chapter | After the chapter quiz, as in chapters 1 and 2 |
| 3 | Recap that stops at the lesson's last question | Lessons 14 to 20, one each | At the end of the lesson. The app cannot play these yet; that has to be built first, for chapters 1 and 2 too |

- All of them are made and approved by the owner, 2026-12-26. The intros and the chapter video are in the app. The recaps are not.
- Lesson 21, the chapter quiz, gets no intro and no recap.
- Each video is shown to the owner for approval before the next one is made.
- An intro does not give away its lesson's answers. A recap uses the last question word for word and does not say the answer before it asks.
- The chapter video plays after the quiz because the quiz starts by building the menu, and the film would show it.
- Once a lesson has a video, a change to its words can mean making the video again.
