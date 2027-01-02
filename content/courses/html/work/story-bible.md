# Story bible: HTML: build your first website

The owner named the cast. Their personalities, voices and places in the world are proposals until the owner approves them. The pronouns are the ones the app's own code uses for them.

## 1. The world

**Maple Yard** is a cobbled yard in a small town, with four doors around it: a kitchen, a workshop, a gallery and a garden gate. Alto, Orb, Shard and Joe each run one, and share one website. People come to eat, to mend a lamp, to look at photographs or to help with the beans.

The website is a set of plain typed notes that somebody put online years ago. It has the right facts, but they are hard to read and harder to find, so people turn up on the wrong day, or not at all.

**The learner is the newcomer** who has just joined the Yard and looks after the website. The four know their own work and what their visitors need. Alto also knows HTML: he teaches the course, and talks the learner through a lesson in his own voice. He taught Joe over the winter, so a learner who picks Joe as their tutor is taught by him instead, in the same steps and in Joe's own words. Orb and Shard do not know it, and do not pretend to. All four bring problems, the learner makes every fix to the code in the lessons, and the four say what they notice afterwards.

Two others do things out of sight. **A helper**, never named, types up new pieces for the pages by copying older ones, and slips now and then. **The company that hosts the website** runs a service that receives whatever a form on the site sends, and passes it to the right one of the four.

It is an ordinary place with ordinary problems. Robots and animals run it, and nobody in the Yard finds that worth mentioning.

## 2. The cast

### Alto (he)
- **Role:** runs the kitchen, which does soup, bread and a long table that anyone can sit at. He is also the course's teacher, and taught Joe what he knows of HTML.
- **Personality:** a warm, generous host who thinks first about whoever is hungry or has come a long way. He says more than he needs to and puts everything in one breath, which is how his page got the way it is.
- **Speaks:** in full, friendly sentences that run on, about the food and the people it is for. He often starts by welcoming someone.
- **Sample line:** "Come in, sit down! There's lentil soup today, and flatbread, and I did write that on the page, but a family just walked past because they thought we only did cake."
- **His part of the site:** the kitchen page, `kitchen.html`: what is on, opening times, recipes, booking the long table.

### Orb (he)
- **Role:** runs the workshop, where people bring broken things and learn to mend them.
- **Personality:** keen and exact. He likes things in order, counts whatever can be counted, and is delighted when a thing works. He takes words at face value, so a vague page truly puzzles him.
- **Speaks:** in short, quick sentences. He gives numbers, and lists his points out loud.
- **Sample line:** "Two problems. One: the lamp class has six steps. Two: the page has them in one sentence. Four people started with step five!"
- **His part of the site:** the workshop page, `workshop.html`: class times, step-by-step repairs, booking a place.

### Shard (she)
- **Role:** runs the gallery and takes many of the photographs in it.
- **Personality:** observant and calm. She notices what others walk past, and cares how a thing comes across to someone meeting it for the first time, including visitors who cannot see the pictures. Dry, never unkind.
- **Speaks:** in few words, with no exclamation marks. She prefers a question to a statement, and lets it stand.
- **Sample line:** "Stand by the door and read it. What did you see first? Not the opening times."
- **Her part of the site:** the gallery page, `gallery.html`: photographs, captions, who made what, what is showing.

### Joe (he)
- **Role:** looks after the garden, and the volunteers who help in it. He learned HTML from Alto over the winter, and teaches the course to a learner who picks him.
- **Personality:** big, gentle and patient. He plans in seasons, and makes sure that the quiet volunteer gets a job too. He is slow to ask for anything for himself.
- **Speaks:** slowly and plainly, often by way of plants, soil or weather, and softens what he asks for with "when you have a moment" or "no rush".
- **Sample line:** "No rush. Beans take nine weeks whatever we do. But folk are planting the seedlings before they've dug the bed, so when you have a moment, that page could use a look."
- **His part of the site:** the garden page, `garden.html`: what to plant when, jobs for volunteers, seed days, signing up to help.

### Shared
The home page, `index.html`, belongs to all four: the Yard's name, its address, notices and the way to the other pages. Any of them may bring a problem there, about their own notice on it or about the Yard as a whole.

## 3. The site, chapter by chapter

| Chapter | Before | After |
|---|---|---|
| 1. Text on a page | Five pages of typed notes. Everything on a page runs together. | Every page has a name, headings, paragraphs, and its important words marked. |
| 2. Lists | The food, the repair steps and the garden jobs are buried in sentences. | They are lists, numbered where the order matters. |
| 3. Links | Each page stands alone. You have to know its address to get there. | The five pages share a menu, link to other sites and lead straight to the part someone wants. |
| 4. Pictures and line breaks | No pictures, and the Yard's address is squeezed onto one line. | Each page has pictures with words, sizes and captions, and the address reads like one on an envelope. |
| 5. The whole page | The pages are only their contents. The browser fills in the rest by guessing. The tabs show file names, and the "é" in Alto's café night shows as two odd signs. | Each page is complete, with a name on its tab, its language and the right letters. |
| 6. Areas of a page | Each page is one long run. Someone who listens to it hears the menu again on every page before the part they came for. | Each page has a header, a menu, a main part and a footer, and its topics are grouped. |
| 7. Tables | Class times, prices and planting months are lines of text that do not line up. | They are tables with headings and captions. |
| 8. Forms | People book by leaving notes under the door, and some have no name on them. | Visitors can book a class, a seat or a garden day, or ask about a photograph, with a form on the page. The learner builds the form. The line with the address of the hosting company's service is supplied, and the service passes each answer on. |
| 9. Check and mend | The pages look right, but hide small mistakes from pieces copied in a hurry by the helper. | The pages pass a checker, and have notes for whoever looks after them next. |

A mistake in a page's code is a slip by the helper, who copies older pieces to make new ones. Say so in a few words when a lesson starts from broken code. It is never the learner's doing, or one of the four's, and nobody is blamed for it. Something the pages simply lack, such as a list or a title, was never there.

## 4. Rules for every lesson

1. One of the four brings one problem, on their own page or the home page. A second character appears only if the problem needs both.
2. The first time in each lesson that a character, the Yard or a page comes up, say in a few words who or what it is. Nobody needs an earlier lesson's story.
3. The problem is what a visitor to the page meets: they miss something, misread it, cannot get to it, or cannot hear or see it. The code is what puts it right.
4. In the printed lesson, the characters talk about the page and the visitors, never about tags, and the lesson's own voice explains the code. Alto and Joe explain code only in the lines they say aloud (`voice/` and `voice/joe/`), where each calls his own page "my page".
5. Orb and Shard do not know the answer. Alto and Joe do, but never say it before the learner has given it. In the printed lesson Joe still brings his problem like the others. The learner decides and makes the change.
6. After the change, a character says what they can now see on the page. No praise that would fit any lesson.
7. Nobody is upset with the learner, in a hurry with them, or worse off because they were slow or wrong.
8. Across a chapter, each skill is used on at least two of the five pages, and all four characters appear.
9. How the characters look, and that they are robots or animals, stays out of it unless the lesson uses it.
10. No character outside this cast is named. Others are "a visitor", "the helper" or "a family".
11. Until chapter 5, a lesson shows only the contents of a page. If it matters, say that the lines around it come later.
12. Each page keeps the facts given to it in earlier lessons, such as names, days and prices, so that pages do not contradict each other. The chapter plan lists them.
13. A lesson's order follows from what it teaches (a new tag, a judgement, things used together, exact spelling): 6 to 9 graded cards, at most two typed cards, never one straight after the other, none with more than three gaps. Lessons next to each other do not unfold in the same order.
