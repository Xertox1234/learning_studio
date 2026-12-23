# Chapter 2 plan: Lists (`lists`)

**The chapter ends when** the learner can choose the right kind of list for some text and build it, including a list inside a list.

**Earlier skills it brings back:**

| Skill | Where |
|---|---|
| `html-paragraphs` | 9 (a paragraph beside a list), 11 (a paragraph where an item should be) |
| `html-section-headings` | 11 (a puzzle), 13 |
| `html-close-elements` | 9 to 13 |
| `html-nest-elements` | 9 to 13, wherever an `li` closes before its list |

**Skills that later work rests on, and the lessons that practise them** (the quiz not counted):

| Skill | Lessons |
|---|---|
| `html-bulleted-list` | 9, 11, 12 |
| `html-list-items` | 11, 12 |

**What the browser shows.** Each mistake below was opened in Chrome on 2026-12-23, and the lessons say only what was seen there:

- Lines inside `ul` with no `li` run together on one line, set in from the edge, with no bullet.
- A `p`, an `h2` or bare text directly in a list has no bullet or number. In an `ol` it is not counted: the next item takes the next number.
- With no `</ul>`, the paragraph after the list is set in like the items. With `<ul>` typed in its place, the paragraph is set in further than the items.
- A missing `</li>` does not show.
- A smaller list inside its item and one between two items look the same. So do `</li>` and `</ul>` in the wrong order at the end of a smaller list.
- With no `</ul>` for the smaller list, the next item of the big list joins the smaller one.
- A list inside a list is set in further. Its bullets are hollow.

**Facts about the pages,** which later chapters keep to (bible, rule 12), added to those in the plan for chapter 1:

- **Kitchen:** the menu changes from day to day. Lesson 9's day has lentil soup, flatbread and plum cake. On lesson 12's day everyone gets a soup, flatbread and plum cake, and chooses one of three soups: lentil, tomato or leek. At the long table you take a bowl, fill it and sit where you like.
- **Workshop:** mending a puncture: take off the wheel, find the hole, glue on a patch, put the wheel back. For the bike class, bring your bike, a pump, a spanner and an old towel. To change a bulb: unplug the lamp, let the bulb cool, put in a new one.
- **Gallery:** sells postcards, prints (small and large) and frames, by the door. The photographs in the show are of puddles, windows of shops and buses, and people waiting and running. Umbrellas and wet boots stay by the door. The way to the show: walk past the long window, go in by the side door, climb the stairs.
- **Garden:** today's jobs are to water the beans, weed the carrots, fill the bird bath and sweep the path. To sow beans you need a pot and some soil: fill the pot, push in a bean, water it. A little sand can go in with the soil. Old shoes and a hat are a good idea.

**How the code is laid out.** From lesson 9 on, each item is on its own line and starts with two spaces, and a smaller list is set in further. Lesson 9 says that the browser ignores those spaces.

## Lesson 9: A menu in one long sentence

- **New idea:** a `ul` with an `li` for each item makes a bulleted list.
- **Goal:** turn items whose order does not matter into a bulleted list.
- **Skills:** `html-bulleted-list`
- **Needs:** `html-paragraphs` (1), `html-close-elements` (3), `html-nest-elements` (6)
- **Scenario:** Alto runs the kitchen at Maple Yard. His page has today's food in one long, friendly sentence, and cake comes first in it. A family read the start, thought that the kitchen only did cake, and walked past hungry. The learner makes the food a list, so that all three things can be seen at a glance.
- **The change that saves the day:** `<ul>` and `</ul>` round the food, and `<li>` and `</li>` round each thing. A paragraph for each would show three separate notices, and nothing would say that they belong together.
- **Rule without the story:** when a sentence names several things of one kind and their order makes no difference, make a `ul`, with an `li` for each thing.
- **Cards:** 15, about 7 minutes.
  1. Heading: they only saw the cake.
  2. Text: this is the code of the line.
  3. Code example, marked as what the page has now: one paragraph with three foods in it.
  4. Heading: a list has an item for each thing.
  5. Text: `ul` is the whole list, short for unordered list; `li` is one item. Each `li` closes before the list does. Words with no `li` get no bullet and run on in one line.
  6. Code example, complete: the bike class list on the workshop page, with a paragraph before it. Explanation: the spaces at the start of the lines are for the people who read the code.
  7. Quiz: reads `<ul><li>Soup</li><li>Bread and cheese</li></ul>` and says how many bullets the page shows.
  8. Tap: `<ul>`, a pair of `li` tags round each of the three foods, `</ul>`. One extra piece: `<p>`.
  9. Heading: when to make a list.
  10. Text: what Alto now sees; the rule without the story.
  11. Heading: where the list ends.
  12. Text: a missing `</ul>` lets the next paragraph be set in like an item, and a missing `</li>` does not show but is still worth typing.
  13. Typed: the tag names `ul` and `li`, each once for all its tags (gallery page: what is for sale).
  14. Typed: all the whole tags of a list of two items (garden page: what to bring).
  15. Quiz: which code gives gloves and a bucket an item each; wrong ones put both in one item, and make two lists with no items.
- **Used on:** kitchen, workshop, gallery, garden.

## Lesson 10: First this, then that

- **New idea:** `ol` is for a list whose order matters.
- **Goal:** choose a numbered list for steps that must be done in order, and build it.
- **Skills:** `html-numbered-list`
- **Needs:** `html-bulleted-list` (9), `html-close-elements` (3), `html-nest-elements` (6)
- **Scenario:** Orb runs the workshop at Maple Yard. The helper who types up the pages has put his four steps for mending a puncture in a bulleted list, copied from another page. Bullets look like things to pick from, and two people started with the glue, before they had found the hole. The learner makes it a numbered list.
- **The change that saves the day:** `ol` in place of `ul`, in both tags. The items stay as they are.
- **Rule without the story:** swap two items in your mind. If the list is then wrong, use `ol`. If it is just as good, use `ul`.
- **Cards:** 13, about 7 minutes.
  1. Heading: glue first, hole later.
  2. Text: this is the code; every step has a bullet, and nothing says where to start.
  3. Code example, marked as not right yet: the four steps in a `ul`.
  4. Heading: numbers say what comes first.
  5. Text: `ol` is short for ordered list; its items are `li` too; the browser writes the numbers, so there are none in the code.
  6. Code example, complete: what to do at the long table (kitchen page). Explanation: add a step in the middle, and the browser numbers them again.
  7. Quiz: reads an `ol` of three steps for sowing a bean and says which number stands beside the last one. One wrong option is that there is none, because the code has none.
  8. Choice: the opening and the closing tag of Orb's list, from the `ul` and `ol` tags.
  9. Heading: does the order matter?
  10. Text: what Orb now sees; the rule without the story.
  11. Typed: the tag names of two lists on one page, `ul` for what you need and `ol` for what to do (garden page: sowing a bean).
  12. Typed: all the whole tags of an `ol` with two steps (gallery page: hanging a frame).
  13. Quiz: which of three lists on a page needs `ol`: the way to the show, against the frame colours and the things for sale.
- **Used on:** workshop, kitchen, garden, gallery.

## Lesson 11: The line that is not an item

- **New idea:** only `li` elements go directly inside a list.
- **Goal:** find what sits in a list without being an item, and put it right.
- **Skills:** `html-list-items`, `html-section-headings`, `html-bulleted-list`
- **Needs:** `html-bulleted-list` (9), `html-numbered-list` (10), `html-paragraphs` (1), `html-close-elements` (3), `html-section-headings` (4), `html-important-words` (5), `html-nest-elements` (6)
- **Scenario:** Joe looks after the garden at Maple Yard. His page has a list of today's jobs for volunteers. The helper who types up the pages made one of them, filling the bird bath, a paragraph. It has no bullet, so it looks like a remark about the carrots above it, nobody picks it, and the bath is dry. The learner makes it an item like the others.
- **The change that saves the day:** `<li>` and `</li>` in place of `<p>` and `</p>`, on one line.
- **Rule without the story:** directly between a list's own tags there are only `li` elements. Everything that is part of the list goes inside one of them, and a heading for the whole list goes above it.
- **Cards:** 14, about 8 minutes.
  1. Heading: the job that nobody picked.
  2. Text: this is the code; compare the lines.
  3. Code example, marked as broken: four jobs, the third in `p` tags.
  4. Heading: only items go directly in a list.
  5. Text: directly in a `ul` or `ol` there may only be `li` elements; the browser shows anything else with no bullet or number, and does not count it. Other elements may go inside an `li`.
  6. Code example, complete: an `ol` for changing a bulb, whose first `li` has `strong` in it (workshop page).
  7. Quiz: reads an `ol` with a `p` between two items and says which number stands beside the last item.
  8. Tap: Joe's bird bath line: `<li>`, the words, `</li>`. One extra piece: `<p>`.
  9. Heading: a heading for the whole list.
  10. Text: what Joe now sees; a heading that names the list is not one of its items, so it goes above `<ul>`; the rule without the story.
  11. Quiz: an `h2` sits directly inside a `ul`; says which change makes it name the whole list and leaves only items inside.
  12. Typed: the level of a heading above a list, one level under the page's `h1` (gallery page). Carries `html-section-headings`.
  13. Typed: the whole tags of a list and of both its items, with the heading above it given (workshop page). Carries `html-bulleted-list`.
  14. Quiz: in which list is everything inside an item; wrong ones have a `p`, and bare words, between two items.
- **Used on:** garden, workshop, gallery.

## Lesson 12: Three kinds of soup

- **New idea:** a smaller list goes inside the `li` it belongs to.
- **Goal:** put a smaller list inside the item that it tells you more about.
- **Skills:** `html-list-in-list`, `html-list-items`, `html-bulleted-list`
- **Needs:** `html-bulleted-list` (9), `html-numbered-list` (10), `html-list-items` (11), `html-nest-elements` (6), `html-close-elements` (3)
- **Scenario:** Alto runs the kitchen at Maple Yard. Lunch today is soup, flatbread and plum cake, and people choose one of three soups. On his page, "Soup: choose one" and everything after it are items of one list, so nothing shows where the choice ends. A visitor thought that it meant one thing from the whole list, took the lentil soup, and went without the flatbread and the cake. The learner puts the three kinds in a list of their own, inside the soup's item.
- **The change that saves the day:** `<ul>` after "Soup: choose one", and `</ul></li>` after the last kind, so that the soup's item holds the smaller list. Writing "lentil soup" and so on in full would not show what the choice is between.
- **Rule without the story:** when some things are kinds or parts of one item, give them a list of their own, between that item's words and its `</li>`.
- **Cards:** 14, about 8 minutes.
  1. Heading: choose one of what?
  2. Text: this is the code; every line is an item of the same list.
  3. Code example, marked as not right yet: six items in one `ul`.
  4. Heading: a list inside an item.
  5. Text: the soup's `li` stays open while the smaller list starts and ends, and closes after it. The browser sets the smaller list in further.
  6. Code example, complete: what to bring to the bike class, with two kinds of tool under "Tools" (workshop page).
  7. Quiz: reads a list with a smaller one in its first item and says which item a thing belongs to.
  8. Tap: Alto's list: `<ul>` after "Soup: choose one", then `</ul>` and `</li>` after the last kind. One extra piece: `<li>`.
  9. Heading: when the page looks fine.
  10. Text: what Alto now sees; if the item is closed before the smaller list starts, the page looks the same, but the smaller list is directly inside the big one and belongs to no item; the rule without the story.
  11. Quiz: reads such a list and says what is wrong with it. Carries `html-list-items`.
  12. Typed: `<ul>`, `</ul>` and `</li>` on the gallery page (prints in two sizes).
  13. Typed: the whole tags of a smaller list and of its items, inside a step of an `ol` (garden page). Carries `html-bulleted-list`.
  14. Quiz: in which line is the smaller list inside its item; wrong ones close the item too early, and have no smaller list.
- **Used on:** kitchen, workshop, gallery, garden.

## Lesson 13: Chapter quiz: Lists

- **New idea:** none. It checks the four skills of the chapter.
- **Goal:** choose, build and mend lists, with a list inside a list.
- **Skills:** the four of this chapter, `html-section-headings`, `html-close-elements`, `html-nest-elements`
- **Needs:** lessons 9 to 12, and `html-section-headings` (4), `html-close-elements` (3), `html-nest-elements` (6)
- **Scenario:** Shard runs the gallery at Maple Yard. The part of her page called "Your visit" tells people what they can do, how to get to the show and what hangs there, all in one block of text with a few lists that the helper left half done. Visitors arrive without having taken any of it in. The learner sets that part of the page out from top to bottom.
- **The change that saves the day:** a heading above each list, `ul` for what can be done in any order, `ol` for the way to the show, and a smaller list for the kinds of photograph.
- **Rule without the story:** none new.
- **Cards:** 13, about 8 minutes.
  1. Heading: before you come.
  2. Text: what the learner will do, and that some pieces have a slip by the helper in them.
  3. Typed: the levels of two headings. The things to do are still a sentence here.
  4. Typed: all the whole tags of a list of two things to do.
  5. Quiz: why the way to the show should be an `ol`.
  6. Typed: both tags of the list with the way to the show. One step still has no tags.
  7. Tap: the step that still has no tags: `<li>`, the words, `</li>`. One extra piece: `<p>`.
  8. Quiz: reads an `ol` with a paragraph between its items and says which number the last item has.
  9. Choice: the closing tags after the last item of a list with a paragraph under it.
  10. Quiz: reads a list whose closing tag has no slash, and says what the page shows for the paragraph after it.
  11. Tap: the smaller list with two kinds of photograph, opened and closed inside its item. One extra piece: `<li>`.
  12. Typed: the three closing tags at the end of a list inside a list.
  13. Quiz: which line puts the smaller list inside the right item.
- **Used on:** the gallery page. The skills were used on the other pages in lessons 9 to 12.

| Skill | Checked by |
|---|---|
| `html-bulleted-list` | card 4 |
| `html-numbered-list` | cards 5 and 6 |
| `html-list-items` | cards 7 and 8 |
| `html-list-in-list` | cards 11 and 13 |
| `html-section-headings` | card 3 |
| `html-close-elements` | cards 9 and 10 |
| `html-nest-elements` | card 12 |

Practised together: cards 5 and 6 choose between the two kinds, card 11 puts one list inside another, and card 12 closes both lists and the item between them.
