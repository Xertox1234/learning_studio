# The owner's edits

For `/build-course`, section 6. The owner says in chat what to change in finished lessons, in any wording. Read `shared.md` first. Every change is made in the course files, never on the Wagtail page.

## Each batch of notes

1. **Record them before changing anything.** Add a row for each to `work/chapters/<key>/owner-notes.md`, in the owner's words: `| # | Date | Note | What was done | Also changed |`. Leave the last two empty: that is what an open note looks like. Ask about a note only if you cannot tell what it wants.
2. **Look for a half-written chapter.** The checks and the import cover the whole course. If another chapter has lesson files but is not yet `reviewed`, tell the owner that this note waits until it is, and go on with that chapter. Do the note now only if they say so, knowing that unreviewed lessons would be imported too. Once you start on the note, set this chapter's stage back to `reviewed` if it is later than that, because the checks have to run again.
3. **Ask before touching what was approved.** If a note would change the outline, `course.json`, or the world or a bio in the story bible, show the exact words before and after and wait for a yes, unless the owner asked for that very change to that document. Write the proposal in the note's row, and the answer when it comes. Hold the import until it is answered. On a no, do what the note allows without it, and record that. After a yes, change the outline first, then `course.json` to match, and give the change a single look. Chapter keys and skill slugs never change once imported.
4. **Make the change**, after reading what "Before you edit a lesson or pool file" in `shared.md` names. If step 6 calls for a look, write its `changes.md` first. Change the plan too where the note does. Look for the same fault in the chapter's other lessons and its pool, and fix it there.
5. **If the note is really a rule**, such as "shorter intros", add it to "Rules for every lesson" in the story bible, for later chapters. This needs no yes.
6. **Run the machine checks.** If a question, puzzle or pool item is new or changed, or teaching that one rests on has gone, give it a single look in `reviews/owner-<first note's number>/`, unless the chapter's rounds are still going, when it belongs to the next one. Reworded text and intros get no look. List all of it under "Changed after the review".
7. **Close the notes:** fill in the last two columns, and take out any parked row that is now fixed. Then go back to the table in section 2 of `build-course`, which leads to the review, the checks or the import, by the chapter's stage.

## A lesson edited in Wagtail

The importer refuses a lesson that was edited there, on every import. Look in `owner-notes.md` for a choice about that lesson. If there is none, say that your change is in the files but not on the page, ask which version to keep, and record the answer in a row of its own, such as "Lesson 3: keep the page's version".

- **The page's:** close the row at once. Ask the owner to paste its wording, and treat what they paste as a note, from step 1. Later imports go on refusing the lesson. That is expected, so do not ask again: the report says "refused, as you chose on `<date>`". If a later note changes that lesson, give the owner the new wording to put on the page themselves.
- **The files':** the owner deletes that draft in Wagtail, which loses their edits there. The row stays open until then. When they say it is gone, run section 5 of `build-course` again: the import makes a new draft. Close the row. The choice is then used up: if the page is edited again, ask again.
