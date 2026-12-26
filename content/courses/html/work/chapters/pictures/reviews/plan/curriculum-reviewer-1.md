Verdict: changes needed

| # | Where | Rule | What is wrong | Change to make |
|---|---|---|---|---|
| 1 | `/Users/williamtower/projects/learning_studio/.claude/worktrees/html-chapter-4/content/courses/html/work/chapters/pictures/plan.md`, chapter 4, lesson 28, "Needs" | CU-04: "the outline or plan does not say what a lesson depends on" | Two needs are missing from the "Needs" line. (a) Cards 3 and 5 rest on what an empty `alt` does. Card 3 has the wrong piece `""`, with the explanation "an empty one would leave nothing to press". Card 5 asks what is missed when "a picture in a link has `alt=""`". That is `html-decoration`, taught in lesson 25. (b) Card 10 has the learner type "the closing tags that are still open after a picture: `</a>` and `</p>`". That is `html-close-elements`, taught in lesson 3. Both are taught earlier, so the order of lessons is right and only the declaration is wrong. | In lesson 28's "Needs" line, add `html-decoration` (25) and `html-close-elements` (3). No card has to change. |

Rules checked: CU-01, CU-02, CU-03, CU-04, CU-05, CU-06, CU-07, CU-08, CU-09, CU-10, CU-11, CU-12, CU-13, CU-14, CU-15
