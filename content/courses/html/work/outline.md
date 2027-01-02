# Outline: HTML: build your first website

## 1. Course page

| Field | Value |
|---|---|
| Language | HTML |
| Title | HTML: build your first website |
| Slug | `html-first-website` |
| Course code | `HTML-1` |
| Short description | Learn HTML, the language web pages are written in, by mending and building the website of Maple Yard: a kitchen, a workshop, a gallery and a garden that share one site. No coding experience needed. |
| Detailed description | `<p>Every web page is made of <b>HTML</b>. In this course you look after the website of Maple Yard, where Alto runs the kitchen, Orb the workshop, Shard the gallery and Joe the garden. Their pages need work, and you do it, one small change at a time.</p><p>You start with plain text and finish with a site of linked pages that has lists, pictures, tables and forms. Each lesson teaches one idea and takes about 3 to 6 minutes. Each chapter ends with a quiz.</p><p>The course covers what a page says and how it is built. Colours and layout come from another language, CSS, which is not part of this course.</p>` |
| Difficulty | `beginner` |
| Estimated duration | About 7 hours |
| Free | Yes (`true`). A free course uses the scripted tutor, which answers from each card's own hints, for everyone. |

## 2. Who it is for

Someone who has never written code and wants to make web pages.

**What they already know**

- How to use a computer and the web: browser, website, web page, a link you click, type, press.
- That a web page has an address, which they can type or paste into the browser.
- That a browser can have several tabs open.
- How to fill in a form on a website, such as a name and an email address.

**What they do not know, so the course teaches it**

- What code, HTML and a tag are: lesson 1.
- What an element is: lesson 3.
- What an attribute is: lesson 14.
- How a page on a site is named, and what `.html` at the end means: lesson 16.
- What the end of a picture's file name, such as `.jpg`, means: lesson 23.
- What a screen reader is: lesson 24.
- What happens to a form after it is sent: lesson 52.

Each is explained in a sentence or two where the lesson's idea needs it.

They need no files, folders or programs of their own. Everything is written inside the lessons.

## 3. What the learner can do at the end

- Write a complete HTML page from the first line to the last.
- Mark text up as headings, paragraphs, lists, links, pictures, tables and forms, choosing each for what the text is.
- Join several pages into one site with a menu.
- Write pages that also work for someone who listens to them instead of looking at them.
- Find a mistake in a page, with a checker's help, and mend it.

## 4. Chapters

### Chapter 1: Text on a page (`text-on-a-page`)

**Description:** Turn plain text into paragraphs and headings, and make the words that matter stand out.

**The chapter ends when** the learner can take a page of plain text and mark up its headings, paragraphs and important words, with every tag closed and in the right order. The quiz gives them untidy pages to complete and mend, with at least one question for each skill below.

| Slug | Name | Description | Taught in |
|---|---|---|---|
| `html-paragraphs` | Paragraphs | Put each separate thought in its own paragraph with a pair of p tags. | 1 |
| `html-main-heading` | Main heading | Mark the page's one main heading with h1. | 2 |
| `html-close-elements` | Closing tags | Find and add a missing or mistyped closing tag. | 3 |
| `html-section-headings` | Heading levels | Pick the heading level that shows which part belongs under which. | 4 |
| `html-important-words` | Important words | Mark words the reader must not miss with strong. | 5 |
| `html-nest-elements` | Closing in the right order | Close the inner element before the outer one. | 6 |
| `html-stressed-words` | Stressed words | Mark a word you would stress when speaking with em. | 7 |

| Lesson | The one new idea | Needs |
|---|---|---|
| 1. Two notices in one lump | A pair of `p` tags marks where a paragraph starts and ends. (Explains code, HTML and tag.) | nothing |
| 2. What is this page called? | `h1` marks the page's main heading. | `html-paragraphs` |
| 3. The heading that would not stop | An element goes on until its closing tag, so a missing one changes what follows. (Explains element: the two tags and what is between them.) | `html-paragraphs`, `html-main-heading` |
| 4. Which part belongs where? | `h2` and `h3` show which parts sit under which heading. | `html-paragraphs`, `html-main-heading`, `html-close-elements` |
| 5. The line nobody noticed | `strong` marks the words in a sentence that the reader must not miss. | `html-paragraphs`, `html-close-elements` |
| 6. Tags that cross over | An element that starts inside another must also end inside it. | `html-paragraphs`, `html-close-elements`, `html-important-words` |
| 7. Say it out loud | `em` marks a word that is stressed, which changes what the sentence means. | `html-paragraphs`, `html-close-elements`, `html-section-headings`, `html-important-words`, `html-nest-elements` |
| 8. Chapter quiz: Text on a page | No new idea. | every skill of this chapter |

### Chapter 2: Lists (`lists`)

**Description:** Turn crowded sentences into lists that people can follow, in order or not.

**The chapter ends when** the learner can choose the right kind of list for some text and build it, including a list inside a list. The quiz asks them to choose, build and mend lists.

| Slug | Name | Description | Taught in |
|---|---|---|---|
| `html-bulleted-list` | Bulleted lists | Turn items whose order does not matter into a ul list. | 9 |
| `html-numbered-list` | Numbered lists | Turn steps whose order matters into an ol list. | 10 |
| `html-list-items` | What goes in a list | Put everything in a list inside its li items. | 11 |
| `html-list-in-list` | A list inside a list | Put a smaller list inside the item it belongs to. | 12 |

| Lesson | The one new idea | Needs |
|---|---|---|
| 9. A menu in one long sentence | A `ul` with an `li` for each item makes a bulleted list. | `html-paragraphs`, `html-close-elements`, `html-nest-elements` |
| 10. First this, then that | `ol` is for a list whose order matters. | `html-bulleted-list`, `html-close-elements`, `html-nest-elements` |
| 11. The line that is not an item | Only `li` elements go directly inside a list. | `html-bulleted-list`, `html-numbered-list`, `html-paragraphs`, `html-section-headings` |
| 12. Three kinds of soup | A smaller list goes inside the `li` it belongs to. | `html-bulleted-list`, `html-numbered-list`, `html-list-items`, `html-nest-elements` |
| 13. Chapter quiz: Lists | No new idea. | every skill of this chapter, `html-section-headings`, `html-close-elements`, `html-nest-elements` |

### Chapter 3: Links (`links`)

**Description:** Join pages together, and give people links that say where they go.

**The chapter ends when** the learner can build a page's menu, with links to other pages, other sites and parts of a page. The quiz asks them to complete and mend links of each kind.

| Slug | Name | Description | Taught in |
|---|---|---|---|
| `html-link-other-site` | Links to other sites | Turn words into a link to another website with a and href. | 14 |
| `html-quote-attributes` | Quote marks in tags | Find and mend a missing or mismatched quote mark round an attribute's value. | 15 |
| `html-link-own-page` | Links between your pages | Link to another page of the same site by its file name. | 16 |
| `html-link-text` | Words that make a good link | Write link words that say where the link goes. | 17 |
| `html-name-a-part` | Naming part of a page | Give one element on a page a name with id. | 18 |
| `html-link-to-part` | Links to part of a page | Link to an element on the page by its id, with #. | 19 |

| Lesson | The one new idea | Needs |
|---|---|---|
| 14. An address nobody can press | An `a` element with an `href` turns words into a link. (Explains attribute, and shows the quote marks as part of how `href` is written.) | `html-paragraphs`, `html-close-elements`, `html-nest-elements` |
| 15. The link that vanished | A missing quote mark makes the browser swallow what follows. | `html-link-other-site`, `html-close-elements` |
| 16. Next door on the same site | A file name in `href` leads to another page of the same site. (Explains file name and `.html`.) | `html-link-other-site`, `html-quote-attributes` |
| 17. Click here for what? | A link's words should say where it goes, even when read alone. | `html-link-other-site`, `html-link-own-page`, `html-quote-attributes` |
| 18. Which part do you mean? | An `id` gives one element on the page a name of its own. | `html-quote-attributes`, `html-section-headings` |
| 19. Straight to the soup | `#` and an `id` in `href` lead to that part of the page. | `html-name-a-part`, `html-link-other-site`, `html-quote-attributes`, `html-link-text`, `html-section-headings` |
| 20. One menu for the whole site | No new idea: a list, links to the site's pages and good link words make a menu. | `html-bulleted-list`, `html-list-items`, `html-nest-elements`, `html-link-own-page`, `html-link-text`, `html-quote-attributes` |
| 21. Chapter quiz: Links | No new idea. | every skill of this chapter, `html-bulleted-list`, `html-list-items`, `html-nest-elements` |

### Chapter 4: Pictures and line breaks (`pictures`)

**Description:** Add pictures that load without a jump, and describe them for people who cannot see them.

**The chapter ends when** the learner can put a picture on a page with a source, a size, a caption and the right words for someone who cannot see it, and knows which tags have no closing tag. The quiz asks them to complete and mend pictures, to choose the words, and to find a closing tag that should not be there.

| Slug | Name | Description | Taught in |
|---|---|---|---|
| `html-no-closing-tag` | Tags that stand alone | Write an element that holds nothing, such as br, without a closing tag. | 22 |
| `html-pictures` | Pictures | Show a picture from a file with img and src. | 23 |
| `html-picture-words` | Words for a picture | Write alt text that says what a picture tells the reader. | 24 |
| `html-decoration` | Pictures that say nothing | Give a picture that is only decoration an empty alt. | 25 |
| `html-picture-size` | Room for a picture | Keep a picture's space on the page with width and height. | 26 |
| `html-captions` | Captions | Tie a caption to its picture with figure and figcaption. | 27 |

| Lesson | The one new idea | Needs |
|---|---|---|
| 22. An address on one line | An element that holds nothing has no closing tag. (The example is `br`, explained in a phrase as the start of a new line. When to choose it is not taught.) | `html-paragraphs`, `html-close-elements` |
| 23. The empty gallery wall | `img` shows the picture file named in `src`. (Explains `.jpg`.) | `html-no-closing-tag`, `html-quote-attributes`, `html-link-own-page` |
| 24. Tell me what is in it | `alt` holds words that take the picture's place for someone who cannot see it. (Explains screen reader.) | `html-pictures`, `html-quote-attributes` |
| 25. Just a line of leaves | An empty `alt` tells a screen reader to pass over a decoration. | `html-pictures`, `html-picture-words`, `html-quote-attributes` |
| 26. The page that jumps | `width` and `height` keep a picture's space before it arrives. | `html-pictures`, `html-picture-words`, `html-quote-attributes` |
| 27. Whose picture is this? | `figure` holds a picture together with its `figcaption`. | `html-pictures`, `html-picture-words`, `html-nest-elements`, `html-paragraphs`, `html-close-elements` |
| 28. Press the picture | No new idea: a picture inside a link, whose `alt` says where the link goes. | `html-pictures`, `html-picture-words`, `html-link-own-page`, `html-link-text`, `html-nest-elements`, `html-quote-attributes` |
| 29. Chapter quiz: Pictures and line breaks | No new idea. | every skill of this chapter, `html-quote-attributes`, `html-nest-elements`, `html-link-own-page` |

### Chapter 5: The whole page (`whole-page`)

**Description:** Write the lines around your content that tell the browser what kind of page it has been given.

**The chapter ends when** the learner can write a complete page, from its first line to its last. The quiz asks them to complete and mend whole pages.

| Slug | Name | Description | Taught in |
|---|---|---|---|
| `html-page-parts` | Head and body | Put what the reader sees in the body and facts about the page in the head. | 30 |
| `html-page-title` | The name on the tab | Name a page for its browser tab with title. | 31 |
| `html-doctype` | The first line | Start a page with the doctype line. | 32 |
| `html-page-language` | The page's language | Say which language a page is in with lang. | 33 |
| `html-letters` | Letters that show properly | Make every letter and sign show properly with a charset line. | 34 |

| Lesson | The one new idea | Needs |
|---|---|---|
| 30. Two halves of a page | An `html` element holds a `head`, with facts about the page, and a `body`, with what the reader sees. (A finished `title` line, explained in a phrase as the page's name, is given to put in the `head`.) | `html-nest-elements`, `html-close-elements`, `html-main-heading`, `html-paragraphs` |
| 31. Which tab is ours? | `title`, in the `head`, is the name on the browser tab. | `html-page-parts`, `html-close-elements`, `html-main-heading` |
| 32. The very first line | `<!doctype html>` tells the browser to follow today's rules for pages. | `html-page-parts`, `html-page-title` |
| 33. Read in the wrong accent | `lang` on the `html` element says which language the page is in. | `html-page-parts`, `html-quote-attributes`, `html-doctype` |
| 34. The café with the strange letter | `<meta charset="utf-8">` tells the browser how the page's letters are stored. | `html-page-parts`, `html-page-title`, `html-no-closing-tag`, `html-quote-attributes` |
| 35. Chapter quiz: The whole page | No new idea. | every skill of this chapter, `html-nest-elements`, `html-close-elements`, `html-no-closing-tag`, `html-quote-attributes`, `html-main-heading`, `html-paragraphs` |

### Chapter 6: Areas of a page (`page-areas`)

**Description:** Divide a page into areas, so that people who use a screen reader can go straight to the part they want.

**The chapter ends when** the learner can divide a complete page into its areas and choose the right element for each. The quiz asks them to name, complete and mend the areas of whole pages.

| Slug | Name | Description | Taught in |
|---|---|---|---|
| `html-header-area` | The top of a page | Mark the opening area of a page with header. | 36 |
| `html-main-area` | The main part | Mark the one area that holds what the page is for with main. | 37 |
| `html-footer-area` | The end of a page | Mark the closing area of a page with footer. | 38 |
| `html-nav-area` | The menu area | Mark the site's main group of links with nav. | 39 |
| `html-sections` | Sections | Group what belongs under one heading with section. | 40 |
| `html-articles` | Pieces that stand alone | Mark a piece that would make sense on another page with article. | 41 |

| Lesson | The one new idea | Needs |
|---|---|---|
| 36. Where does the page begin? | `header` marks the opening area of a page. | `html-page-parts`, `html-main-heading`, `html-paragraphs`, `html-nest-elements` |
| 37. Skip to the good part | `main` marks the one area that holds what the page is for. | `html-page-parts`, `html-header-area`, `html-nest-elements`, `html-paragraphs` |
| 38. The small print | `footer` marks the closing area of a page. | `html-page-parts`, `html-main-area`, `html-header-area`, `html-no-closing-tag`, `html-paragraphs`, `html-nest-elements` |
| 39. Which links are the menu? | `nav` marks the site's main group of links. | `html-bulleted-list`, `html-list-items`, `html-link-own-page`, `html-header-area`, `html-footer-area`, `html-nest-elements`, `html-quote-attributes` |
| 40. Three topics in one heap | `section` groups what belongs under one heading. | `html-main-area`, `html-section-headings`, `html-paragraphs`, `html-nest-elements`, `html-close-elements` |
| 41. A notice that can travel | `article` marks a piece that would make sense on another page. | `html-main-area`, `html-sections`, `html-section-headings`, `html-paragraphs`, `html-nest-elements` |
| 42. Chapter quiz: Areas of a page | No new idea. | every skill of this chapter, `html-page-parts`, `html-section-headings`, `html-nest-elements`, `html-bulleted-list`, `html-link-own-page` |

### Chapter 7: Tables (`tables`)

**Description:** Set facts out in rows and columns that people can look up, or have read to them.

**The chapter ends when** the learner can tell when facts need a table, and build one with headings and a caption. The quiz asks them to choose, build and mend tables.

| Slug | Name | Description | Taught in |
|---|---|---|---|
| `html-table-cells` | Rows and cells | Build a table from rows of cells with table, tr and td. | 43 |
| `html-table-headings` | Headings in a table | Mark the cells that name a row or column with th. | 44 |
| `html-heading-scope` | Which way a heading points | Say whether a heading is for its row or its column with scope. | 45 |
| `html-table-caption` | A table's caption | Say what a table shows with a caption as its first line. | 46 |
| `html-table-or-list` | Table or list? | Choose a table when each item has the same several facts, and a list when it does not. | 47 |

| Lesson | The one new idea | Needs |
|---|---|---|
| 43. Times that will not line up | A `table` is made of rows (`tr`), and each row is made of cells (`td`). | `html-nest-elements`, `html-close-elements` |
| 44. Ten what? | `th` marks a cell that names the others in its row or column. | `html-table-cells`, `html-nest-elements`, `html-close-elements` |
| 45. Hearing a table | `scope` says whether a heading is for its row or its column. | `html-table-cells`, `html-table-headings`, `html-quote-attributes` |
| 46. A table of what? | `caption`, first inside the table, says what the table shows. | `html-table-cells`, `html-table-headings`, `html-nest-elements` |
| 47. Table or list? | A table suits items that each have the same several facts. | `html-table-cells`, `html-table-headings`, `html-bulleted-list`, `html-list-items` |
| 48. Chapter quiz: Tables | No new idea. | every skill of this chapter, `html-nest-elements`, `html-close-elements`, `html-quote-attributes`, `html-bulleted-list` |

### Chapter 8: Forms (`forms`)

**Description:** Let visitors book a place or ask a question, with a form that everyone can fill in.

**The chapter ends when** the learner can build a labelled form that asks for the right things and has a button to send it. The quiz asks them to complete and mend forms.

| Slug | Name | Description | Taught in |
|---|---|---|---|
| `html-text-field` | A box to type in | Give visitors a one-line box to type in with input. | 49 |
| `html-field-labels` | Labels | Tie a label to its field with for and id. | 50 |
| `html-buttons` | Buttons | Give visitors something to press with button. | 51 |
| `html-form` | Forms | Keep fields and the button that sends them together with form. | 52 |
| `html-field-names` | Names for answers | Name the answer a field sends with name. | 53 |
| `html-field-types` | The right kind of field | Choose the type that fits an answer, such as email or date. | 54 |
| `html-required-fields` | Answers you must have | Stop a form from being sent without an answer with required. | 55 |
| `html-long-answers` | Room for a long answer | Give visitors several lines to write in with textarea. | 56 |
| `html-choices` | A choice from a list | Let visitors choose one answer from a list with select and option. | 57 |

| Lesson | The one new idea | Needs |
|---|---|---|
| 49. Somewhere to write a name | `input` puts a one-line box on the page. | `html-no-closing-tag`, `html-paragraphs` |
| 50. A box for what? | A `label` belongs to the field whose `id` is in its `for`. | `html-text-field`, `html-name-a-part`, `html-quote-attributes`, `html-close-elements` |
| 51. Nothing to press | `button` makes something to press, with words that say what it does. | `html-text-field`, `html-field-labels`, `html-close-elements` |
| 52. The button that does nothing | `form` holds the fields that its button sends. (Explains that a program on a server receives them. The `action` line with that program's address is given, not taught.) | `html-text-field`, `html-field-labels`, `html-buttons`, `html-nest-elements` |
| 53. An answer with no question | `name` says what an answer is when it arrives. | `html-form`, `html-text-field`, `html-field-labels`, `html-buttons`, `html-quote-attributes` |
| 54. Not an email address | `type` says what kind of answer a field takes. | `html-text-field`, `html-field-labels`, `html-field-names`, `html-quote-attributes` |
| 55. A booking from nobody | `required` stops the form from being sent while a field is empty. | `html-form`, `html-text-field`, `html-field-labels`, `html-field-types`, `html-buttons`, `html-quote-attributes` |
| 56. More than one line to say | `textarea` is a box with several lines. | `html-text-field`, `html-field-labels`, `html-field-names`, `html-close-elements`, `html-quote-attributes` |
| 57. One of these, please | `select` offers a list of `option` answers to choose one from. | `html-field-labels`, `html-field-names`, `html-nest-elements`, `html-close-elements`, `html-quote-attributes` |
| 58. Chapter quiz: Forms | No new idea. | every skill of this chapter, `html-name-a-part`, `html-quote-attributes`, `html-nest-elements`, `html-close-elements`, `html-no-closing-tag` |

### Chapter 9: Check and mend (`check-and-mend`)

**Description:** Find the mistakes that a browser hides, and leave a page that the next person can work on.

**The chapter ends when** the learner can take a page with several mistakes, use a checker's messages to find them and mend them in a sensible order. The quiz does this with whole pages that use elements from every chapter.

| Slug | Name | Description | Taught in |
|---|---|---|---|
| `html-special-characters` | Signs that HTML uses itself | Show < and & in your text with &lt; and &amp;. | 59 |
| `html-comments` | Notes in the code | Leave a note in the code that the page does not show. | 60 |
| `html-checker-messages` | What a checker tells you | Use a checker's message to find the place to mend. | 61 |
| `html-first-mistake` | Mend the first one first | Pick the mistake that causes the other messages, and mend it first. | 62 |

| Lesson | The one new idea | Needs |
|---|---|---|
| 59. The price that disappeared | `<` and `&` belong to HTML, so to show them you write `&lt;` and `&amp;`. | `html-paragraphs`, `html-important-words`, `html-close-elements` |
| 60. A note for the next person | A comment is in the code but not on the page. | `html-paragraphs`, `html-section-headings`, `html-bulleted-list` |
| 61. The page looks fine | A checker lists mistakes that the browser hides, each with its line. | `html-close-elements`, `html-nest-elements`, `html-quote-attributes`, `html-picture-words`, `html-field-labels`, `html-list-items` |
| 62. Five messages, one mistake | One mistake can cause several messages, so mend the first and check again. | `html-checker-messages`, `html-close-elements`, `html-nest-elements`, `html-quote-attributes`, `html-bulleted-list`, `html-link-own-page`, `html-link-other-site` |
| 63. Chapter quiz: Check and mend | No new idea. | every skill of this chapter, `html-paragraphs`, `html-main-heading`, `html-section-headings`, `html-close-elements`, `html-nest-elements`, `html-bulleted-list`, `html-list-items`, `html-link-own-page`, `html-quote-attributes`, `html-pictures`, `html-picture-words`, `html-page-parts`, `html-page-title`, `html-main-area`, `html-table-cells`, `html-field-labels` |

## 5. The welcome

The screens before lesson 1, word for word. The extras are named as in `content/courses/README.md`.

### Screen 1: Welcome to your first website

`pictures`: Alto (`robot`), Orb (`orb`), Shard (`shard`), Joe (`joe`)

Hello, and welcome! This course is for people who have never written code. If you can type and use a website, you know enough to start.

### Screen 2: What you will make

Web pages are written in a language called HTML. It tells the browser what each part of a page is, such as a heading, a paragraph or a picture.

`example`:

- before: The kitchen Soup is served from 12 to 3. Bread, flatbread, cake. Come in!
- after: `<h2>The kitchen</h2><p>Soup is served from 12 to 3.</p><ul><li>Bread</li><li>Flatbread</li><li>Cake</li></ul><p><b>Come in!</b></p>`
- label: Plain text on one side, and the same words as a page with a heading, a paragraph and a list on the other

You start with plain text and finish with a small website of linked pages. Colours and layout come from another language, CSS, which is not part of this course.

### Screen 3: What we will cover

`chapters`: the course's own chapters are listed

Each lesson teaches one idea and takes about 3 to 6 minutes. Every lesson ends with a question, and every chapter ends with a quiz.

### Screen 4: How it works

You read a little, then try it yourself.

`points`:

- **Getting it wrong is fine:** A wrong answer costs nothing, and you can try again as often as you like.
- **Stop when you like:** Your place is saved when you leave.
- **See how you are doing:** Open the Dashboard from the menu under your name. It shows the lessons you have finished, your points and what comes next.

### Screen 5: Meet Maple Yard

Maple Yard is a small place where four neighbours share one website. You have just joined them, and the website is your job.

`people`:

- Alto (`robot`): runs the kitchen.
- Orb (`orb`): runs the workshop.
- Shard (`shard`): runs the gallery.
- Joe (`joe`): looks after the garden.

Alto knows HTML and will teach you as you go. He taught Joe too, so either of them can be your teacher. Orb and Shard do not know it. Making the changes is your job.

## 6. Skills that later work rests on

"Practised in" leaves out the chapter quiz.

| Skill | Practised in its own chapter | Comes back in |
|---|---|---|
| `html-paragraphs` | 1, 2, 3, 5 | 14, 22, 30, 36 to 38, 40, 41, 59, 63 |
| `html-main-heading` | 2, 3, 4 | 30, 31, 36, 63 |
| `html-close-elements` | 3, 4, 5, 6, 7 | every later chapter |
| `html-section-headings` | 4, 7 | 11, 13, 18, 40, 41, 60, 63 |
| `html-nest-elements` | 6, 7 | every later chapter |
| `html-bulleted-list` | 9, 11, 12 | 20, 39, 47, 60, 62 |
| `html-list-items` | 11, 12 | 20, 39, 47, 61 |
| `html-link-other-site` | 14, 15, 17, 19 | 62 |
| `html-quote-attributes` | 15, 16, 17, 18, 19, 20 | every later chapter |
| `html-link-own-page` | 16, 17, 20 | 23, 28, 39, 62 |
| `html-name-a-part` | 18, 19 | 50, and every labelled field after it |
| `html-no-closing-tag` | 22, 23 | 34, 38, 49 |
| `html-pictures` | 23, 24, 25, 26, 27, 28 | 61, 63 |
| `html-picture-words` | 24, 25, 26, 27, 28 | 61, 63 |
| `html-page-parts` | 30, 31, 33, 34 | 36 to 38, 42, 63 |

## 7. Mistakes beginners make

| Mistake | Dealt with in | Comes back in |
|---|---|---|
| A closing tag is missing, or has no slash | 3 | 6, 9, 14, 31, 43, 56, 61, 62 |
| Tags closed in the wrong order | 6 | 7, 12, 20, 27, 39, 57, 61, 62 |
| An element where it is not allowed, such as a paragraph directly in a list | 11 | 12, 20, 47, 61 |
| A quote mark missing round an attribute's value | 15 | 16, 23, 33, 50, 61, 62 |
| A heading picked for its size, or a level skipped | 4 | 11, 18, 40, 63 |
| Link words such as "click here" | 17 | 19, 20, 28 |
| A closing tag on an element that has none | 22 | 23, 34, 49 |
| No `alt`, or one that gives the file name | 24 | 25, 26, 28, 61, 63 |
| No page language | 33 | 35 |
| A field with no label | 50 | 53, 54, 56, 57, 61 |
| A bare `<` or `&` in the text | 59 | 63 |
| Mending the last message first | 62 | 63 |

## 8. Compared with a published curriculum

Compared with MDN's Semantic HTML curriculum: basic syntax, document structure, lists, advanced text, links, media, forms and buttons, tables, debugging. The main topics come in the same order, from basic syntax to debugging, apart from these differences:

| Difference | Reason |
|---|---|
| The `doctype`, `head`, `title`, `lang` and `charset` wait until chapter 5. MDN starts with them. | They change nothing the learner can see on the page, and they need attributes, nesting and tags with no closing tag, which chapters 1 to 4 teach. A browser fills in the missing parts, so the earlier pages still work. |
| Heading levels are in chapter 1, and page areas in chapter 6. MDN keeps both under document structure. | Headings are needed at once. Areas make sense only when a page has a menu, pictures and a `body` to divide. |
| Attributes have no lesson of their own before links. MDN explains them with basic syntax. | A link is the first element that needs one, so the learner meets the need first. Quote marks, where the mistakes are, get their own lesson right after. |
| `strong` and `em` come before lists, and `br` after links. MDN keeps them together, between lists and links. | Lesson 6 needs an element inside a paragraph to teach closing in the right order, which every list then relies on. `br` is the simplest element with no closing tag, so it comes just before `img`, which is another. |
| Tables come before forms. MDN's curriculum page has forms first, and its tutorials have tables first. | A table is only more nesting. A form brings in `for`, `name` and sending, which are new kinds of idea. |
| Advanced text is cut to `strong`, `em` and `br`, and to signs such as `&lt;` in chapter 9. Quotations, abbreviations, dates, raised and lowered text and description lists are left out. | A first site can do without them, and each would cost a lesson. |
| Sound and video are left out. | They need files and formats that the lessons cannot show well, and nothing later rests on them. |
| Links to email addresses, links that open a new tab, and folder paths are left out. | The site's pages sit side by side, so a file name is enough. The forms in chapter 8 give visitors a way to get in touch. |
| Tick boxes, round buttons and checking patterns are left out, and where a form is sent (`action`) is given and not taught. | `select` covers choosing one answer. What receives a form is a program on a server, which HTML cannot make. In the story the company that hosts the site runs one, so lesson 52 says what it does and supplies the line with its address. |
| Merged table cells are left out. | They make a table harder to follow for someone listening to it. |
| Reading a page's source and the browser's own tools are left out of chapter 9. | They sit outside the lessons, so they could not be practised or checked here. The checker's messages are shown in the lesson. |
