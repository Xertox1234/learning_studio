# Chapter 1 plan: Text on a page (`text-on-a-page`)

**The chapter ends when** the learner can take a page of plain text and mark up its headings, paragraphs and important words, with every tag closed and in the right order.

**Earlier skills it brings back:** none. This is the first chapter.

**Shortened on 2027-01-02** for the owner's notes 5 and 6. The card lists below are the lessons as first written, and they number every block. Each lesson has a line "Now" with the cards that are left, in their order; there a card is a screen, so a heading with its reading is one card, as in `reshape.md`, which has the reason for every card. The tables of skills count the old cards: `reshape.md`, "Checked across the chapter", has them as they are now.

**Skills that later work rests on, and the lessons that practise them** (the quiz not counted):

| Skill | Lessons |
|---|---|
| `html-paragraphs` | 1, 2, 3, 5 |
| `html-main-heading` | 2, 3, 4 |
| `html-close-elements` | 3, 4, 5, 6, 7 |
| `html-section-headings` | 4, 7 |
| `html-nest-elements` | 6 (since 2027-01-02; lesson 7's card had four typed gaps) |

**What the browser shows.** Each mistake below was opened in Chrome on 2026-12-22, and the lesson says only what was seen there.

**Facts about the pages,** which later chapters keep to (bible, rule 12):

- **Home:** the Yard opens at 9. Everyone is welcome.
- **Kitchen:** soup from 12 to 3, bread baked at 8, shut on Mondays, open on Sundays. Anyone can sit at the long table all day, and it is free.
- **Workshop:** lamp class on Tuesdays at 6, bike class on Saturday mornings at 10. One lamp each, unplugged first.
- **Gallery:** open Wednesday to Sunday. The show is "Rain on Glass", photographs of the town in wet weather, on the first floor. The front door is shut this week, so visitors use the side door.
- **Garden:** the gate shuts at 5. Seed day is the first Saturday of the month. Volunteers water and weed. Gloves are welcome but not needed.

## Lesson 1: Two notices in one lump

- **New idea:** a pair of `p` tags marks where a paragraph starts and ends.
- **Goal:** put each separate thought in its own paragraph.
- **Skills:** `html-paragraphs`
- **Needs:** nothing. Explains code, HTML and tag.
- **Scenario:** Alto runs the kitchen at Maple Yard. His page has two notices: soup is served from 12 to 3, and anyone can sit at the long table all day. He put them on two lines, but the page shows them as one lump, and people think that they can sit there only from 12 to 3. The learner gives each notice its own paragraph.
- **The change that saves the day:** `<p>` and `</p>` round each notice. Pressing Enter does not do it, because the browser shows a new line in the code as a space.
- **Rule without the story:** on any page, each separate thought goes between its own `<p>` and `</p>`.
- **Cards:** 11, about 4 minutes. Rebuilt on 2026-12-23 at the owner's request: less reading, more doing. Every card is a task, and the page is seen before a question asks about it.
- **Now:** cards 1, 2, 4, 6, 8, 7, 9, 11: 8 cards, about 4 minutes.
  1. Quiz: which one is the paragraph tag. Explains tag.
  2. Tap: a whole paragraph from three pieces. Says that the closing tag is the one with the slash.
  3. Typed: a word between the tags.
  4. Quiz: which tag ends a paragraph.
  5. Tap: the closing tag from its four signs.
  6. Tap: a pair of tags round each of Alto's two notices. The learner sees one line become two paragraphs.
  7. Quiz: how the page shows two paragraphs written on one line.
  8. Typed: the letter `p`, once for both tags (gallery page).
  9. Typed: both whole tags (workshop page).
  10. Typed: all four tags round two notices (garden page).
  11. Quiz: two lines of code with no tags show as one line.
- **Used on:** kitchen, gallery, workshop, garden.

## Lesson 2: What is this page called?

- **New idea:** `h1` marks the page's main heading.
- **Goal:** mark a page's one main heading.
- **Skills:** `html-main-heading`
- **Needs:** `html-paragraphs` (1)
- **Scenario:** Shard runs the gallery at Maple Yard. Her page opens with its name, but the name is one more paragraph and looks like all the others. A visitor who comes to it from a friend's message cannot tell at a glance whose page it is. The learner makes the name the main heading.
- **The change that saves the day:** `<h1>` and `</h1>` in place of the `p` tags round "Maple Yard Gallery".
- **Rule without the story:** a page has one `h1`, and it says what the whole page is about.
- **Cards:** 14, about 6 minutes.
- **Now:** cards 1, 2, 3, 4, 5, 6, 8, 9: 8 cards, 5 of them tasks, about 5 minutes.
  1. Heading: whose page is this?
  2. Text: the scenario.
  3. Code example, marked as what the page has now: the name and a line of text, both in `p`.
  4. Heading: the main heading.
  5. Text: what `h1` does; "h" for heading, 1 for the top.
  6. Code example, complete: the garden page's name and one paragraph.
  7. Quiz: reads a heading and two paragraphs and says which words stand out as the largest.
  8. Choice: the opening and closing tag round the gallery's name, from `h1` and `p` tags.
  9. Heading: one name for the whole page.
  10. Text: what Shard now sees; the rule without the story.
  11. Quiz: picks the line that suits as the main heading of the kitchen page.
  12. Typed: the tag name, once for both tags (workshop page).
  13. Typed: both whole tags (home page).
  14. Quiz: which line makes "Garden" the main heading; wrong ones use `p` and a made-up `<h>`.
- **Used on:** gallery, garden, kitchen, workshop, home.

## Lesson 3: The heading that would not stop

- **New idea:** an element goes on until its closing tag, so a missing one changes what follows.
- **Goal:** find and add a missing or mistyped closing tag.
- **Skills:** `html-close-elements`
- **Needs:** `html-paragraphs` (1), `html-main-heading` (2). Explains element.
- **Scenario:** Orb runs the workshop at Maple Yard. He asked for a heading, and the helper who types up the pages left the slash out of its closing tag. Now every line on the page is as big as the heading, and people cannot tell which line is the page's name. The learner puts the closing tag right.
- **The change that saves the day:** the `/` in `</h1>`.
- **Rule without the story:** an element runs from its opening tag to its closing tag. If the closing tag is missing, the browser carries on.
- **Cards:** 13, about 7 minutes.
- **Now:** cards 1, 4, 2, 6, 3, 5, 7, 8: 8 cards, 5 of them tasks, about 5 minutes.
  1. Heading: everything is a heading.
  2. Text: the scenario.
  3. Code example, marked as broken: `<h1>Workshop<h1>` and two paragraphs.
  4. Heading: an element ends at its closing tag.
  5. Text: what an element is, and why the second `<h1>` closes nothing.
  6. Code example, complete: a gallery heading and paragraph.
  7. Quiz: reads a heading with no closing tag followed by a paragraph and says what the page shows.
  8. Choice: the closing tag after "Workshop", from `</h1>`, `<h1>`, `</p>`.
  9. Heading: some missing tags do not show.
  10. Text: what Orb now sees; a missing `</p>` often looks fine, and is still worth adding; the rule without the story.
  11. Typed: the closing tag of a heading (garden page).
  12. Typed: the closing tags of a heading and of a paragraph (kitchen page).
  13. Quiz: says what is wrong with `<p>The gate shuts at 5.<p>`.
- **Used on:** workshop, gallery, garden, kitchen.

## Lesson 4: Which part belongs where?

- **New idea:** `h2` and `h3` show which parts sit under which heading.
- **Goal:** pick the heading level that shows which part belongs under which.
- **Skills:** `html-section-headings`
- **Needs:** `html-paragraphs` (1), `html-main-heading` (2), `html-close-elements` (3)
- **Scenario:** Joe looks after the garden at Maple Yard. His page has a part about seed day and a part about helping out, which covers watering and weeding. The names of the parts look like all the other lines, so nothing shows that watering and weeding are jobs under helping out. People who come only for seed day think that watering is part of it, and bring watering cans. The learner marks the names, so that the page shows its parts and what belongs to each.
- **The change that saves the day:** `h2` for "Seed day" and "Helping out", and `h3` for "Watering" and "Weeding", which are parts of helping out. More `h1` headings would not show that.
- **Rule without the story:** go one level down for a part of the thing above. Choose the level by where the part belongs, not by its size.
- **Cards:** 13, about 7 minutes.
- **Now:** cards 1, 2, 3, 4, 5, 6, 8: 7 cards, 4 of them tasks, about 4 minutes.
  1. Heading: watering cans on seed day.
  2. Text: the scenario.
  3. Code example, marked as what the page has now: the names as paragraphs.
  4. Heading: levels show what belongs to what.
  5. Text: `h2` for a part of the page, `h3` for a part of that part.
  6. Code example, complete: the workshop page with two `h2` and one `h3`.
  7. Quiz: reads `h1`, `h2`, `h3` on one line and says which heading the last one belongs to.
  8. Choice: the levels of three names on Joe's page, from `h1`, `h2`, `h3`. Each gap stands for both tags.
  9. Heading: pick a level by its place.
  10. Text: what Joe now sees; the rule without the story; do not jump from `h1` to `h3`.
  11. Typed: two tag names, an `h2` and the `h3` under it (gallery page).
  12. Typed: the whole tags round one part's name (kitchen page).
  13. Quiz: a heading chosen for its size skips a level; says what is wrong.
- **Used on:** garden, workshop, gallery, kitchen.

## Lesson 5: The line nobody noticed

- **New idea:** `strong` marks the words in a sentence that the reader must not miss.
- **Goal:** mark the words that matter most in a sentence.
- **Skills:** `html-important-words`
- **Needs:** `html-paragraphs` (1), `html-close-elements` (3)
- **Scenario:** Shard runs the gallery at Maple Yard. The front door is shut this week, and her page tells people to use the side door, in the middle of the directions. The words are in the right place, because people follow the directions in order, but they look like the words round them, and visitors stand at the front door. The learner marks the words where they are.
- **The change that saves the day:** `<strong>` and `</strong>` round "side door".
- **Rule without the story:** put `strong` round the few words that a reader must not miss.
- **Cards:** 13, about 6 minutes.
- **Now:** cards 1, 2, 4, 5, 3, 7, 8: 7 cards, 4 of them tasks, about 4 minutes.
  1. Heading: at the wrong door.
  2. Text: the scenario.
  3. Code example, marked as what the page has now.
  4. Heading: words the reader must not miss.
  5. Text: `strong` goes inside the paragraph, round the words; browsers usually show them bold.
  6. Code example, complete: a sentence from the garden page.
  7. Quiz: reads a paragraph with `strong` in it and says which words stand out.
  8. Tap: `<strong>`, the words, `</strong>` in the directions. One extra piece: `<p>`.
  9. Heading: a few words, not the whole page.
  10. Text: what Shard now sees; the rule without the story.
  11. Typed: the tag name, once for both tags (workshop page).
  12. Typed: both whole tags (kitchen page).
  13. Quiz: every sentence on a page is in `strong`; says what goes wrong.
- **Used on:** gallery, garden, workshop, kitchen.

## Lesson 6: Tags that cross over

- **New idea:** an element that starts inside another must also end inside it.
- **Goal:** close the inner element before the outer one.
- **Skills:** `html-nest-elements`, `html-close-elements`
- **Needs:** `html-paragraphs` (1), `html-main-heading` (2), `html-close-elements` (3), `html-important-words` (5)
- **Scenario:** Joe looks after the garden at Maple Yard. Only the time that the gate shuts should stand out, but the helper who types up the pages closed `strong` in the next paragraph. The next line says "Bring gloves if you have them." It is bold too now, so it looks like a rule, and people who have no gloves ask where to buy some. The learner closes `strong` where it belongs.
- **The change that saves the day:** `</strong>` before `</p>`, in the first paragraph.
- **Rule without the story:** the element you opened last is the one you close first.
- **Cards:** 13, about 7 minutes.
- **Now:** cards 1, 2, 3, 4, 5, 6, 8: 7 cards, 4 of them tasks, about 4 minutes.
  1. Heading: the wrong line is bold.
  2. Text: the scenario.
  3. Code example, marked as broken: `strong` opens in one paragraph and closes in the next.
  4. Heading: last opened, first closed.
  5. Text: inner and outer; why the bold ran on.
  6. Code example, complete: a sentence from the kitchen page.
  7. Quiz: reads a paragraph with `strong` and says which element is still open at a given word.
  8. Tap: `</strong>` then `</p>` on Joe's page. One extra piece: `<strong>`.
  9. Heading: when the page looks fine.
  10. Text: what Joe now sees; the browser often hides two closing tags in the wrong order, and other browsers and tools may not read them the same way; the rule without the story.
  11. Typed: `</strong>` and `</p>` (workshop page).
  12. Typed: `<strong>`, `</strong>` and `</h1>` in a heading (kitchen page).
  13. Quiz: which line has every tag closed and in the right order.
- **Used on:** garden, kitchen, workshop, gallery.

## Lesson 7: Say it out loud

- **New idea:** `em` marks a word that is stressed, which changes what the sentence means.
- **Goal:** mark the word you would stress when speaking.
- **Skills:** `html-stressed-words`, `html-nest-elements`, `html-section-headings`
- **Needs:** `html-paragraphs` (1), `html-main-heading` (2), `html-close-elements` (3), `html-section-headings` (4), `html-important-words` (5), `html-nest-elements` (6)
- **Scenario:** Orb runs the workshop at Maple Yard. His page says "You can bring one lamp", and nine people brought twenty-two. When Orb says it, his voice leans on "one", so everybody hears that he means one and not two. On the page that is lost. The learner marks the word that he stresses.
- **The change that saves the day:** `<em>` and `</em>` round "one". `strong` would say that the word matters more, not that the sentence is about how many.
- **Rule without the story:** read the sentence aloud. If your voice leans on a word, and leaning on another would change the meaning, that word goes in `em`.
- **Cards:** 14, about 8 minutes.
- **Now:** cards 1, 2, 4, 5, 6, 3, 8, 9: 8 cards, 5 of them tasks, about 5 minutes.
  1. Heading: twenty-two lamps.
  2. Text: the scenario.
  3. Code example, marked as what the page has now.
  4. Heading: the word your voice leans on.
  5. Text: `em` is short for emphasis; browsers usually show it in slanting letters.
  6. Code example, complete: a sentence from the kitchen page, with what the stress tells the reader.
  7. Quiz: reads a sentence with `em` round "this" and says what the stress means.
  8. Tap: `<em>`, "one", `</em>` on Orb's page. One extra piece: `</strong>`.
  9. Heading: `em` or `strong`?
  10. Text: what Orb now sees; the rule without the story, and how the two differ.
  11. Typed: the tag name, once for both tags (gallery page).
  12. Typed: the tags of `em` inside `strong`, and the two closing tags after it (garden page). Carries `html-nest-elements`.
  13. Typed: the level of two headings above such sentences (workshop page). Carries `html-section-headings`.
  14. Quiz: picks the word to stress so that a sentence rules out the afternoon.
- **Used on:** workshop, kitchen, gallery, garden.

## Lesson 8: Chapter quiz: Text on a page

- **New idea:** none. It checks all seven skills of the chapter.
- **Goal:** mark up a page of plain text, with every tag closed and in the right order.
- **Skills:** all seven.
- **Needs:** lessons 1 to 7.
- **Scenario:** the home page of Maple Yard's website belongs to Alto, Orb, Shard and Joe together. It is a page of notes in which nothing stands out, and visitors ask at the gate what the page could have told them. The learner marks it up from top to bottom.
- **The change that saves the day:** headings, paragraphs, `strong` and `em` where they belong, each closed in the right order.
- **Rule without the story:** none new.
- **Cards:** 13, about 8 minutes.
- **Now:** cards 1, 2, 3, 5, 6, 7, 9, 10, 11, 12: 10 cards, 9 of them tasks, about 6 minutes.
  1. Heading: the page everyone shares.
  2. Text: the scenario, and what the learner will do.
  3. Typed: the tag name of the page's main heading.
  4. Typed: both tags round a paragraph.
  5. Quiz: reads the kitchen's heading, whose closing tag has no slash, and says what the page shows.
  6. Choice: the closing tags of the kitchen's heading and of the paragraph after it.
  7. Typed: an `h2` for the garden and an `h3` for seed day under it.
  8. Tap: `strong` round "Mondays". One extra piece: `<p>`.
  9. Quiz: what a stressed word tells the reader.
  10. Typed: the `em` tags round a stressed word.
  11. Typed: `</strong>` and `</p>` in the right order.
  12. Quiz: which line closes its tags in the right order.
  13. Quiz: how many paragraphs a line of code makes.
- **Used on:** the home page, with a notice from each of the four.

| Skill | Checked by |
|---|---|
| `html-paragraphs` | cards 4 and 13 |
| `html-main-heading` | card 3 |
| `html-close-elements` | cards 5 and 6 |
| `html-section-headings` | card 7 |
| `html-important-words` | card 8 |
| `html-nest-elements` | cards 11 and 12 |
| `html-stressed-words` | cards 9 and 10 |

Practised together: card 7 joins headings, and cards 8, 10 and 11 put marked words inside paragraphs.
