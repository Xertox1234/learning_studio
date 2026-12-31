# Practice any time: puzzles, films and ten free rounds

Status: draft for the owner's approval, 2026-12-30.

## Intent

The phone app's Practice tab only shows what the learner's skills are due for. Someone who is up to date, or who has never finished a lesson, sees "Nothing to practise right now". The owner calls it "pretty bare" and wants "activities that can be done any time", short enough for a phone: "the option to just watch interactive, one question videos", "quick tap puzzles", and "some sound and sound effects for all of this". It is also what sells the subscription: "practice is 10 free rounds then it's time to subscribe".

## Decided by the owner

- One-question films and quick tap puzzles, with sound.
- Ten free rounds, then subscribe. This is for everyone with an account, including people who have never done a lesson.
- The practice Alto picks stays free and never uses up a round.
- The "Pick an activity" layout, and the five mocked-up screens ("Looks right"). The mockups are kept in `/Volumes/U34Bolt/learning_studio/keep/practice-mockups/` (`practice-screens.html`, `screens.jpg`).

The owner was shown these as suggestions and did not correct them: ten rounds in total and not a day; a round is five puzzles or one film; only finished rounds count; the number left is always visible; the server keeps the count; films can be watched without answering; Alto's choices are not changed by play; no music during puzzles; buying inside the app is a second project.

Everything marked *(my call)* below was not discussed.

## Goals

1. A signed-in person always has something to do in Practice within two taps.
2. After ten finished rounds, someone without a subscription is asked to subscribe, between rounds.
3. Taps, right and wrong answers and finished rounds can be heard and felt.
4. The films that exist are used. None are filmed for this.

## Non-goals

- **Buying inside the app.** Its own project, and it must be finished before the app goes to the stores: Apple 3.1.1 and 3.1.3(b), and Google's payments policy, want this subscription sold in the app too.
- These activities on the website. The website's practice stays as it is.
- New films or new questions. Typed puzzles, timers, scoreboards, streaks.
- Playing without an account or without a connection.

## Anti-goals

- No lives, countdowns or lost points. A wrong answer can always be tried again.
- The subscribe screen never interrupts a round, and never blocks Alto's practice, the forum or a lesson.
- Play never makes Alto's recommendations worse.
- No price in the app's code or words, and no promise about one.
- Alto never stands frozen on screen, except under Reduce Motion.

## Approaches

1. **Pick an activity (chosen by the owner).** Alto's set on top when due, then two activities and a subject. Clearest, and gives "just watch" directly; one more tap before starting.
2. **One Play button.** Films and puzzles in one stream. Fastest to start, but nobody can choose to just watch, and it is hard to see what a round is.
3. **Subjects first.** Good for revising one thing; the names mean little to a newcomer.

How it is built *(my call)*: native screens in the Flutter app, not web pages inside it, so that sound and vibration answer at once and the existing puzzle widgets are reused.

## What people see

### The Practice tab

```
 Practice                                (profile)
 [ Alto picked five for you   Start   (Alto) ]
 Any time                     7 free rounds left
 ■■■□□□□□□□
 (Mix) (Text) (Lists) (Links) (Pictures)
 [ Quick puzzles      Five to tap. About 2 minutes.     ]
 [ Watch and answer   One short film with one question. ]
```

- Alto's card says how many questions there are, as today. "Skills in this set" leaves this tab; the set's own results still list them.
- When nothing is due, his card is replaced by a short one with moving Alto: "You're up to date. Alto will bring skills back when it's time." For someone with no finished lesson: "Finish a lesson on the website and Alto will pick practice for you." *(my call)*
- The bar shows ten steps, used ones dark. Subscribers and staff see neither bar nor number.
- "Mix" is chosen at first. A subject is a chapter of a course that has something to play. The choice lasts until the app is closed. *(my call)*
- An activity with nothing to play for the chosen subject is shown disabled, with "None for Lists yet". If neither activity has anything in any subject, the whole "Any time" part is left out.
- The number left counts finished rounds only. When all ten are finished, it becomes "No free rounds left" and either activity opens the subscribe screen.
- Loading, no connection and a server error behave as they do on the tab today. Alto's part and "Any time" fail separately, so one can be used when the other can't.
- Signed out, the tab asks people to sign in, as today. Its words now mention puzzles and films.

### Quick puzzles

Five, one at a time, on the existing question screens: quizzes and puzzles where pieces are tapped. A step bar shows the place. A wrong answer can be tried again, hints work as today, and there is a sound switch at the top. Closing halfway asks nothing and uses up nothing; starting again continues that round at its first unfinished puzzle.

### Watch and answer

1. The film starts on the tap that opened it. Upright films fill the screen; wide ones sit at the top with the question under them.
2. It stops at its question. The answers come up from the bottom, with "Just show me".
3. A wrong answer is marked, says the film's own small hint if it has one, and can be tried again.
4. The right answer, or "Just show me", plays the ending. Then the round is done.

While it plays: pause, captions on or off, and close. Before the stop there is "Skip to the question". The film can't be moved past its question until that is answered or skipped. With Reduce Motion on, it waits for a tap on Play. If it can't be loaded: "The film could not be played", Try again and Close, and no round is used up.

### A round is done

Moving Alto, the bar, and "6 free rounds left". After puzzles the title is "Four of five first time" ("All five first time" when they were); a hint on a puzzle means it doesn't count as first time. After a film it is "Got it", "Got there" after a wrong answer, or "Now you know" after "Just show me" *(my call)*. Buttons: "Another round" (the same activity and subject), the other activity, and "Done".

### After the tenth round

This takes the place of the "done" screen: "That was your tenth free round", "Subscribe to keep playing puzzles and films whenever you like.", "See the plans", "Back to Practice", and "The practice Alto picks for you is still free." Opened later from the tab, the title is "You've played your ten free rounds" *(my call)*.

"See the plans" opens the website's `/subscribe` in the browser for now. The project for buying in the app replaces it. When the app comes back to the front, the tab asks the server again, so a new subscriber can play at once.

## Rules

### Rounds

- The server decides. A round is made when an activity starts, with its puzzles or film fixed, and marked finished when the app reports the last puzzle solved or the film's ending started *(my call: the ending need not be watched)*.
- Someone may start a round if they are staff, or `subscribed_until` is in the future, or fewer than ten of their rounds count, finished or not. A round counts if it was started without a subscription. Rounds played as a subscriber never count, and a lapsed subscriber has whatever was left of the ten *(my call)*.
- The three-day trial does not give unlimited rounds. It is about the AI *(my call)*.
- One unfinished round is kept per activity and subject, and starting again returns it. So quitting early never costs a round, but it can't be used to see everything for free either.
- Finished and unfinished free rounds together never exceed ten. When they reach ten, starting anything opens the oldest unfinished round, with "Finish this one first"; the subscribe screen comes when all ten are finished *(my call)*.
- An unfinished round can always be finished, also when a subscription ends meanwhile. If its question or film has been withdrawn, a new round replaces it.
- Reporting the same round finished twice counts once. Two phones can't get past ten: the count is read and the round made under a lock on the user. A finish that can't be sent is kept on the phone and sent later; until then the app shows the number that will be true.
- The rounds are personal data: they go when the account is deleted.

### What is chosen

- Only from open courses, by the same rule as practice today (`live().public()`). A paid course's questions are left out *(my call)*.
- **Puzzles:** the kinds `quiz`, `tap_build_code` and `multiple_choice_code`; 69 of the 91 questions today. About two of the five are code puzzles, spread out, as far as there are enough.
- **Mix** draws on the first chapter and the chapters in which the person has finished a lesson. When all of those have been played, it opens the next chapter. A subject draws on all of its chapter.
- Unplayed ones come first, in the author's order, then the ones played longest ago. A subject with fewer than five gives what it has.
- **Films in Mix:** puzzle clips first, because they need no lesson. Then the recaps of lessons the person has finished, then the other recaps in the course's order, so that a newcomer never runs out. When a subject is chosen, all its films are offered. As with puzzles, unseen ones come first, then the ones seen longest ago.
- Results of play are not written to `PracticeAnswer`, so nothing about Alto's choice changes. It shares its questions with play, so Alto may ask one that was met in play; that is accepted *(my call)*.

### Films

- 25 lesson recaps, already in Wagtail as `LessonVideo` with a stop and a question.
- The upright puzzle clips in `/Volumes/U34Bolt/learning_studio/keep/social-puzzles/`: Puzzle 6 in its "new opening" version, 8, 9, 10 and 11: five clips *(my call)*. Puzzles 7 and 12 are left out because the owner has since changed how Tinker and Spotter look, and the clips show the old robots. Loader (9) is the same robot, but without the yard dirt he has now; Alto and Joe have not changed. Puzzles 1 to 5 are left out: "Answer in the comments!" is part of their picture, and in 4 and 5 Alto's face is where the answers go. They would have to be made again.
- No film in practice shows Tinker, Spotter or Rigger in an old look. Their current looks are in `/Volumes/U34Bolt/portfolio/salvage-crew/` (`tinker-spotter-cleaner-2026-12-30/`, `rigger-final/`).
- Each clip gets an app copy: the countdown and the "follow for tomorrow's puzzle" ending are cut, nothing else is changed. It is 720 x 1280 and gets a poster from before the stop, English captions, a transcript in two parts, its question with two or three answers, and a small hint. The owner sees the questions and the cut clips before they are loaded.
- Which films are in practice, in which subject and in what order, is set in Wagtail, so that one can be added or taken out without a new app version. The question and its answers come from the film's `asks` field.
- The four chapter films ask nothing and are not used.
- The files are open to anyone with the address, like the lesson videos. Fine for a free course.

### Sound and vibration

| Moment | Sound | Vibration |
|---|---|---|
| Tap a piece or an answer | short tick | light |
| Piece lands / is taken back | soft knock / the same, falling | none |
| Right | three rising notes | medium |
| Not quite | two low, soft notes; never a buzzer | light, twice |
| Round finished | the "right" notes, longer | medium |
| Round ten finished | the same as any round | medium |

- The sounds are made with the sound kit of the films (`score.mjs`), so that they belong together, and are inside the app. The owner hears them and approves them before they go in; the mockup's were stand-ins.
- They also play in Alto's practice.
- One switch, on at first, in the puzzle screen and in Settings; the phone remembers it. It stops effects, not films. Vibration follows the phone's own setting.
- Effects are silent when the phone is on silent, and don't stop someone's music. A film was asked for, so it is heard on silent too, and pauses other sound while it plays *(my call)*.
- Nothing is told by sound alone.

### Accessibility

Works with VoiceOver and TalkBack, large text and Reduce Motion. The question is announced when the film stops. Captions start on if the phone asks for them. Answers and buttons are at least 44 points high.

## For the builder to decide

Names and shapes of models, addresses and answers; packages for film and sound; how the film setting looks in Wagtail; short subject names ("Text" for "Text on a page"), which need a home; rate limits; how the work is split.

## Building and checking

Suggested order, one pull request each: server; puzzles, sound and the round limit; films in the app; the clips' files and questions.

- Server tests: every rule under "Rounds" and "What is chosen", two starts at once, query counts, and that play leaves Alto's next set unchanged.
- App tests: each screen and state above. Then a run in the iPhone simulator and an Android build.
- On a real phone, by the owner: sound, the silent switch and vibration. A simulator can't show these.

## Known limits

About 14 rounds of puzzles and 30 films exist before they repeat. Enough for ten free rounds; a keen subscriber will meet repeats within weeks. More questions can come from the `question-pool` skill later.
