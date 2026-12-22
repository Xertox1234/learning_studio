# Research: HTML for absolute beginners

Everything here was opened and read on 2026-12-22, through a reader that reported what each page says. Pages that could not be opened are listed at the end and nothing here rests on them.

## Published curricula

- **MDN Curriculum, Semantic HTML.** Order: basic syntax, document structure, lists, advanced text, links, media, forms and buttons, tables, debugging. It asks for heading levels that follow the document's logic, not the size of the text, and for learning the core elements, not all of them. <https://developer.mozilla.org/en-US/curriculum/core/semantic-html/> (read 2026-12-22)
- **MDN, Structuring content with HTML.** Order: basic syntax, page metadata, headings and paragraphs, emphasis and importance, lists, advanced text, structuring documents, links, images, video and audio, tables, forms and buttons, debugging. Short tests sit between the tutorials. It expects no HTML, but does expect the learner to make and manage files. <https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content> (read 2026-12-22)
- **web.dev, Learn HTML.** Order: overview, document structure, metadata, semantic HTML, headings and sections, attributes, text, links, lists, navigation, tables, forms, images, audio and video, then advanced topics. Its page says that it is for novices to experts. <https://web.dev/learn/html.md.txt> (read 2026-12-22)
- **The Odin Project, HTML Foundations.** Order: elements and tags, the page skeleton, text, lists, links and images, then a recipe site as a project. Only the lesson titles were read. <https://www.theodinproject.com/paths/foundations/courses/foundations> (read 2026-12-22)

All four teach text before lists or links, and MDN and web.dev leave forms until the later part. They all put the page skeleton at or near the start.

## The language

From MDN's element reference, <https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements>, one page for each element (all read 2026-12-22).

**Text**
- `p` is a paragraph. Its closing tag may be left out in some places, so a browser copes with a missing one. An empty `p` used for spacing confuses screen readers. [p](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/p)
- `h1` to `h6` are six levels of heading, and both tags are required. Do not pick a level for its size, and do not skip levels. One `h1` on a page is best practice. [Headings](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/Heading_Elements)
- `strong` marks what is important, serious or urgent. `em` marks a word that is stressed, which changes the meaning of the sentence. Neither is for looks. [strong](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/strong), [em](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/em)
- `br` breaks a line, as in an address or poem. It has no closing tag, and is not for making gaps between paragraphs. [br](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/br)

**Lists**
- `ul` is for items whose order does not matter, `ol` for items whose order does. The test is whether moving an item changes the meaning. [ul](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/ul), [ol](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/ol)
- Apart from two elements for scripts, only `li` may sit directly inside a list. A list inside a list goes inside an `li`. (Same pages.)

**Links**
- `a` with `href` makes a link to a page, a file, an address or a part of a page. The link text should say where it goes. [a](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a)
- A file name alone links to a page in the same folder. The same MDN article warns against "click here", against repeating the address as the text, and against several links with the same text that go to different places. [Creating links](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content/Creating_links) (read 2026-12-22)

**Pictures**
- `img` needs a source, and MDN calls `alt` mandatory. `alt` gives the picture's meaning, not its file name or the word "image". `alt=""` marks decoration. `width` and `height` keep space for the picture, so the page does not jump. `figure` and `figcaption` hold a caption. [img](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/img)
- Elements such as `br`, `img`, `input` and `meta` cannot hold anything, so they have only an opening tag. [Void element](https://developer.mozilla.org/en-US/docs/Glossary/Void_element) (read 2026-12-22)

**The whole page**
- `html` holds one `head` and then one `body`. [html](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/html)
- `title` goes in the `head`, once. It shows on the browser tab and is what a screen reader announces. If its closing tag is missing, the browser ignores the rest of the page. [title](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/title)
- `<!doctype html>` at the top keeps the browser out of an old compatibility mode. [Doctype](https://developer.mozilla.org/en-US/docs/Glossary/Doctype)
- `lang` tells screen readers which pronunciation to use. [lang](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/lang)
- `<meta charset="utf-8">` must come near the start of the file. [meta](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta)

**Areas of a page**
- `header` holds the opening part, `main` the page's main content (one that shows on each page), `footer` the closing part and `nav` a main group of links. Not every group of links needs a `nav`. [header](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/header), [main](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/main), [footer](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/footer), [nav](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/nav)
- `section` is a part of a page, nearly always with its own heading. `article` is something complete that would make sense somewhere else. [section](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/section), [article](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/article)

**Tables**
- `table` holds rows (`tr`), and rows hold cells: `td` for facts, `th` for headings. `scope` says whether a heading is for its row or its column. `caption` comes first inside the table. [table](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/table), [tr](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/tr), [th](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/th), [caption](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/caption)

**Forms**
- `input` is a field whose `type` decides what it takes. Without a `name`, its value is not sent. [input](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input)
- `label` is tied to a field when its `for` matches the field's `id`. Grey hint text in a field does not replace it. [label](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/label), [textarea](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/textarea)
- A `button` inside a `form` sends the form unless told otherwise. `textarea` takes several lines, and has a closing tag. [button](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/button), [form](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/form)

`select` was not looked up. Read its page before chapter 8 is planned.

## Mistakes

**In research on learners**
- Park, Dorn and Forte (2015) logged the code of undergraduates in a first web course. Nearly all handed in work with mistakes still in it, and this went on for weeks. About 35% of the errors were about basic tag rules and about 20% about which elements may go inside others. Most errors left in were in code nobody had tested, and nearly all that a checker caught were put right. The figures cover HTML and CSS together. Abstract read only. <https://researchdiscovery.drexel.edu/esploro/outputs/journalArticle/An-Analysis-of-HTML-and-CSS/991019168411004721> (read 2026-12-22)

**Named by a teaching source**
- MDN names forgotten closing tags, tags closed in the wrong order, missing or mixed quote marks, and a bare `<` or `&` in the text. [Basic HTML syntax](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content/Basic_HTML_syntax) (read 2026-12-22)
- What a browser does with them: it adds a missing `</p>` or `</li>` without a sign. An unclosed `strong` runs on to the end of the page. A missing closing quote can make a whole link vanish. One mistake can set off several messages in a checker, some pointing at the wrong place, so mend a few and check again. [Debugging HTML](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content/Debugging_HTML) (read 2026-12-22)

**On real sites, which are not learners' work**
- The WebAIM Million 2026 looked at a million home pages. Among them, 53.1% had a picture with no `alt`, 51% a form field with no label, 46.3% an empty link and 13.5% no page language. Heading levels were skipped on 41.8%, and 15.2% had link text such as "click here". Only 19% of tables were marked up properly as tables of facts. <https://webaim.org/projects/million/> (read 2026-12-22)

## What this means for the course

1. Closing and nesting need their own lessons and have to come back in every chapter.
2. An unclosed `p` shows nothing wrong, so teach closing with a heading, where the fault can be seen.
3. The quote marks round an attribute's value need their own lesson.
4. `alt`, labels, page language, link text and heading order are each taught where the element is taught, not kept for a chapter on accessibility.
5. Learners need to read a checker's messages, because the mistakes that a checker caught were the ones that got mended.

## Could not be opened

SitePoint's article on beginners' errors, the Pressbooks chapter on common mistakes and a paper on core.ac.uk refused the reader. freeCodeCamp's curriculum page came back empty.
