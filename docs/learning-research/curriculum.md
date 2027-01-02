# Curriculum rules

For course outlines and chapter plans. The [README](./README.md) explains the format and the evidence grades.

"The design document" below is [Course writing and reviewing skills: design](../superpowers/specs/2026-12-21-course-writing-skills-design.md).

**Lessons with no new idea.** A chapter quiz is itself a lesson, and CU-07 asks for lessons that join ideas already taught. Neither needs a new idea. For CU-06, fail them only if they bring in something no lesson has taught. The length limits in CU-08 still guide them.

### CU-01 Decide how a chapter ends before listing its lessons
**Do:** Write down what the learner can do at the end of the chapter and which quiz questions or puzzles would show it. Then list only the lessons needed to get there.  
**Fail it when:** A chapter has no stated end result, or a lesson teaches something that no skill in the chapter needs.  
**Why:** Starting from the final check gives the writer a target and keeps out material that nobody needs. This is practice advice: the source is a teaching guide that draws on research, not a test of this method.  
**Source:** Wilson (2019), Ten quick tips for creating an effective lesson (tips 3 and 4, and the conclusion), <https://journals.plos.org/ploscompbiol/article?id=10.1371/journal.pcbi.1006915>

### CU-02 Every skill is something the learner does
**Do:** Name each skill as an action a question or puzzle can check, such as "add a link that opens another page".  
**Fail it when:** A skill is worded as "understand", "know about" or "be familiar with", or you cannot describe a question or puzzle that would show it.  
**Why:** Nobody can see understanding directly, so a goal has to be put as something the learner can show. This is practice advice from a teaching guide.  
**Source:** Wilson (2019), Ten quick tips for creating an effective lesson (tip 3), <https://journals.plos.org/ploscompbiol/article?id=10.1371/journal.pcbi.1006915>

### CU-03 A skill is one thing, not a bundle
**Do:** Split a skill until a wrong answer tells you what the learner is missing.  
**Fail it when:** A skill joins two abilities that could be checked apart ("make lists and links"), or it could be failed for several unrelated reasons.  
**Why:** When one question tests many ideas at once, neither teacher nor learner can tell which idea is missing. This is practice advice: a working group of university teachers studied exam questions and course goals and showed that large tasks can be split, but it did not test whether splitting them improves learning.  
**Source:** Luxton-Reilly and others (2017), Developing Assessments to Determine Mastery of Programming Fundamentals (abstract, section 6 and conclusions), <https://air.uniud.it/bitstream/11390/1127468/5/manuscript.pdf>

### CU-04 Nothing is needed before it is taught
**Do:** For each lesson, list the earlier skills it depends on and the lesson that teaches each one.  
**Fail it when:** A lesson depends on a skill, tag or term that is taught later or nowhere, or the outline or plan does not say what a lesson depends on.  
**Why:** In small studies, pupils who were first taught the smaller skills they lacked did far better on the larger task than pupils who were not. The evidence is mixed in our terms: the groups were small, and they were school pupils learning science and social studies, not programming.  
**Source:** Gagné (1970), Basic Studies of Learning Hierarchies in School Subjects (abstract and the summaries of studies 1 to 4), <https://files.eric.ed.gov/fulltext/ED039611.pdf>

### CU-05 Say what the learner is assumed to know already
**Do:** State who the learner is and what they can already do. Start from the newcomer in [LW-09](./lesson-writing.md), who can use a computer and the web, and say what this course's learner knows beyond that, or does not know. Treat everything else as something to teach, including what feels obvious, such as what a file name ending means.  
**Fail it when:** The outline does not say what a learner knows at the start, or a lesson uses something that this learner does not know, without teaching it. The learner knows what LW-09's baseline says, plus or minus only what the outline states.  
**Why:** Trainee teachers with more advanced mathematics were more likely to misjudge what beginners need first, and their view did not match how pupils actually performed. The evidence is mixed in our terms: it is one study of 48 people, about algebra.  
**Source:** Nathan and Petrosino (2003), Expert Blind Spot among Preservice Teachers (abstract read), <https://eric.ed.gov/?id=EJ782330>

### CU-06 One new idea in each lesson
**Do:** Name the lesson's one new idea in a single sentence. Move any second new idea to its own lesson.  
**Fail it when:** The plan lists two new ideas for a lesson, or the sentence naming the idea needs "and" to join two things the learner has never met.  
**Why:** The limit itself is a product decision. Research gives it some support: beginners learned hard material better when its linked parts were first shown one at a time, while more experienced learners did not need this. That study was of accounting students, so for programming the evidence is mixed.  
**Source:** The design document (proposal 3); Blayney, Kalyuga and Sweller (2016), The Impact of Complexity on the Expertise Reversal Effect (abstract read), <https://eric.ed.gov/?id=EJ1119955>

### CU-07 Ideas taught apart are later used together
**Do:** After teaching linked ideas one by one, plan a lesson or chapter quiz puzzle where the learner uses them together.  
**Fail it when:** A chapter teaches ideas that belong together, such as a list and the links inside it, and no lesson or quiz joins them.  
**Why:** Learners who practised the parts and then the whole did better than learners who practised only the whole. The evidence is mixed in our terms: the study taught university students to write Chinese characters.  
**Source:** Lu, Kalyuga and Sweller (2020), Altering Element Interactivity and Variability in Example-Practice Sequences to Enhance Learning to Write Chinese Characters (abstract read), <https://eric.ed.gov/?id=EJ1261722>

### CU-08 A lesson fits in about 3 to 6 minutes and about 5 to 10 cards
**Do:** Plan each lesson to fit the limit. A lesson made only of small tasks may take less time, about 3 minutes. If it does not fit, split it at a point where the first half makes sense alone.  
**Fail it when:** A lesson's plan needs clearly fewer than 5 or clearly more than 10 cards, or a split leaves a lesson with no finished idea.  
**Why:** The numbers are a product decision, not a finding. The owner lowered both on 2027-01-01. A review of 56 investigations found small to medium gains in learning when multimedia lessons were cut into meaningful parts. It says nothing in favour of these exact limits, and people who already knew the subject remembered more from the cuts than beginners did.  
**Source:** The design document (proposal 3); Rey and others (2019), A Meta-Analysis of the Segmenting Effect (abstract read), <https://eric.ed.gov/?id=EJ1217373>

### CU-09 Read it before writing it
**Do:** Order the work on each new piece of code so that the learner first reads it and says what it does, and only then writes or completes it. A guided build, a tap puzzle with no wrong pieces whose title says what each piece is, counts as reading.  
**Fail it when:** The plan has a learner write or complete a kind of code before any lesson or card has asked them to read it or has led them through it in a guided build.  
**Why:** Writing code that does what you meant depends on knowing what the code does. This is practice advice: the source argues the order carefully, but its trial had nine people learning Python, and its authors list other possible explanations for the better results. Counting a guided build as reading is a product decision.  
**Source:** The owner's later decisions ([README](./README.md)); Xie and others (2019), A theory of instruction for introductory programming skills (abstract and parts of sections 3, 5 and 7), <https://faculty.washington.edu/ajko/papers/Xie2019IntroCSTheoryOfInstruction.pdf>

### CU-10 Skills that later chapters rest on get extra practice
**Do:** Mark the skills that many later chapters rest on. Give each one practice in at least two lessons of the chapter that teaches it, not counting the chapter quiz.  
**Fail it when:** The outline marks no such skills although the course has later chapters, or leaves out one that several later chapters clearly need (name those chapters), or a marked skill is practised in only one lesson of its own chapter. The chapter quiz does not count as a second lesson, because it checks every skill anyway (CU-12). A course with one chapter passes if its outline marks none and gives that reason.  
**Why:** Programming ideas are tightly linked, so an early success may make the next idea easier and an early failure may make it harder. This is practice advice: the source puts it forward as an explanation of exam results, supported by a simulation and other people's research, not by an experiment.  
**Source:** Robins (2010), Learning Edge Momentum: A New Account of Outcomes in CS1 (abstract read), <https://eric.ed.gov/?id=EJ880042>

### CU-11 Skills that later chapters rest on come back
**Do:** Use each skill marked under CU-10 again in at least one later chapter. In the plan for each chapter after the first, name the earlier skills that its lessons or quiz bring back.  
**Fail it when:** A marked skill never comes back in a later chapter, or the plan for a chapter after the first names no earlier skills to bring back. A course with one chapter has no later chapter, so it passes if its outline says so.  
**Why:** Meeting something again after a gap helps people remember it. The evidence is strong in that many studies agree, but the average gain in school classrooms is small. In 2007 an expert panel rated the evidence "moderate" and advised a gap of several weeks to months. Most studies tested facts and simple skills, and an app cannot control how long a learner waits between chapters.  
**Source:** Pashler and others (2007), Organizing Instruction and Study to Improve Student Learning (recommendation 1), <https://ies.ed.gov/ncee/WWC/Docs/PracticeGuide/20072004.pdf>; Ruitenburg and others (2026), A Meta-Analysis of the Effectiveness and Boundary Conditions of Retrieval Practice, Distributed Practice, and Interleaved Practice in Authentic School Classrooms (abstract read), <https://eric.ed.gov/?id=EJ1523570>

### CU-12 The chapter quiz checks every skill in the chapter
**Do:** List the chapter's skills and, beside each, the quiz question or puzzle that checks it.  
**Fail it when:** A skill from the chapter has no question or puzzle in the chapter quiz, or the quiz asks for something no lesson has taught.  
**Why:** Answering questions from memory helps people remember, more than reading the material again does, so a skill the quiz leaves out misses that benefit. The evidence for quizzing is strong, in schools and colleges. Covering every skill is our own step from there.  
**Source:** Pashler and others (2007), Organizing Instruction and Study to Improve Student Learning (recommendation 5b), <https://ies.ed.gov/ncee/WWC/Docs/PracticeGuide/20072004.pdf>; Ruitenburg and others (2026), A Meta-Analysis of the Effectiveness and Boundary Conditions of Retrieval Practice, Distributed Practice, and Interleaved Practice in Authentic School Classrooms (abstract read), <https://eric.ed.gov/?id=EJ1523570>

### CU-13 Plan for the language's best-known beginner mistakes
**Do:** List the mistakes beginners are known to make in this language. Give each one a lesson or puzzle, and bring it back later. For HTML, that includes tags that are left open or closed in the wrong order, and elements placed where they are not allowed.  
**Fail it when:** The outline names no common mistakes, or it names one that no lesson or quiz deals with. For an HTML course, also fail it when opening, closing and nesting tags is covered once and never practised again.  
**Why:** In one university web course, nearly every student left code mistakes unfixed in assessed work, and the mistakes went on for weeks. More than half of those unfixed mistakes were about nesting: 35% were the simple tag rules and about 20% were which elements may go inside others. The evidence is mixed in our terms: it is one course, and it shows which mistakes happen, not that this rule prevents them.  
**Source:** Park, Dorn and Forte (2015), An Analysis of HTML and CSS Syntax Errors in a Web Development Course (abstract read), <https://researchdiscovery.drexel.edu/esploro/outputs/journalArticle/An-Analysis-of-HTML-and-CSS/991019168411004721>

### CU-14 Compare the order of topics with a respected course
**Do:** Set the outline beside at least one published curriculum for the language and note each place where the order differs, with the reason. For HTML, the MDN curriculum goes from basic syntax to page structure, lists, text, links, media, forms and buttons, then tables.  
**Fail it when:** The outline names no curriculum it was compared with, or it moves or leaves out a main topic without giving a reason.  
**Why:** This is practice advice. A published order is a check against gaps, not proof of the best order: MDN itself tells teachers they may group the topics differently.  
**Source:** MDN Web Docs (read 2026), MDN Curriculum: Semantic HTML, <https://developer.mozilla.org/en-US/curriculum/core/semantic-html/>; MDN Web Docs (2026), Resources for educators, <https://developer.mozilla.org/en-US/docs/Learn_web_development/Educators>

### CU-15 Plan tasks, not reading
**Do:** In a chapter plan, make every card a quiz or a puzzle, and give each the one thing it adds. Where an explainer about the lesson's idea exists, plan it as the first card. If one idea cannot be taught inside a task, plan one reading screen for it and say why.  
**Fail it when:** A chapter plan has a card that only asks the learner to read, other than an explainer as the first card or one reading screen with its reason. An outline cannot fail this rule.  
**Why:** This is a product decision. LW-15 has the details and asks the same of the finished lesson; it is here too because the plan decides which cards there are.  
**Source:** The owner's later decisions ([README](./README.md))
