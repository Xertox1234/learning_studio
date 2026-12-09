# Scripted tutor, free courses and the upgrade notice

Status: approved 2026-12-08; details revised the same day after plan review (see Decisions).

## Why

AI help costs money for each question. Owner's ruling: AI is for subscribers and learners in the 3-day free
trial. Two more groups still need a tutor, and neither may cost the owner anything:

- **Learners whose trial is over and who have no subscription.** Owner: "after three days they get
  programmed responses only with an upgrade banner present", warned in the app and by email.
- **Everyone on the free foundation courses** (beginner HTML, CSS, JavaScript and their history). These
  courses are free whatever the account's status, and the owner said they "will show a scripted assistant
  experience". No real courses exist yet.

## Who gets what

| Page belongs to | Learner | Tutor | Upgrade banner |
|---|---|---|---|
| a free course | anyone signed in | scripted | no |
| a paid course | staff, in trial, or subscribed | AI (as today) | no |
| a paid course | trial over, not subscribed | scripted | yes |

"Free course" means the `CoursePage` above the page has `is_free` ticked. Lessons sit under a course, and
exercises sit under a lesson or a course, so every tutor page has one. A page with no course above it counts
as paid.

The tutor still needs a signed-in learner, as it does today. Whether guests may read free courses is
outside this design.

## Parts

1. **`is_free` starts unticked.** `CoursePage.is_free` defaults to `True` today, so every new course would
   be scripted-only and, once payments exist, free. Change the default to `False`; the author ticks it on
   each free course. Existing pages keep their value, so they stay free until unticked (owner's call).
   A not-free course with no price shows no price and no "Purchase required".
2. **Tutor mode.** `tutor_mode(user, page) -> "ai" | "scripted"` in `apps/users/access.py`, following
   the table. `ask_tutor` uses it in place of today's 403 refusal: a learner who isn't allowed AI no
   longer gets `AI_LOCKED_MESSAGE`. They get a scripted reply instead.
3. **Scripted replies.** No model call. Each question gets the card's next authored hint, in authoring
   order: a lesson card's `hints`, an exercise's `progressive_hints`, a step's `hint` then its
   `progressive_hints`. The position is the number of scripted replies this learner already has on this
   card in the last 12 hours (nothing reloads old chats, so a returning learner starts again). Lesson
   puzzles' hints are generated in the browser, so a fill-in-the-blank card gives its optional per-blank
   hints and then points to the card's Hint button; the other puzzle types only point to the Hint button.
   Quizzes and reading cards have no hints. Once the hints run out, the reply is a fixed closing line:
   - paid course: "That's all the help I have for this one. The AI tutor can go further — it comes with a
     subscription."
   - free course: "That's all the hints I have for this one. Have another read of the card and try again."
   - card with no hints at all: the same closing line straight away.
   Scripted replies are stored as `TutorExchange` rows like AI ones, so the chat history shows them. They
   count toward the daily message limit, and they never cost lesson points. (Since (a2): a puzzle card's
   hints are local and count toward nothing; only server-served stored hints count.)
4. **The page tells the UI the mode.** The tutor's page data carries `tutor_mode`. In scripted mode the
   chat shows no points-cost note, and the panel is labelled as hints rather than AI. Today's locked state
   (the form hidden behind "AI help comes with a subscription.") goes away: learners can always ask.
5. **Upgrade banner.** For a signed-in learner with `can_use_ai === false`: a thin strip at the top of the
   site layout (not on exercise pages, which the layout can't tell free from paid), and the same note inside
   the tutor panel wherever the tutor is scripted because access ended. Never on a free course. Text: "Your free AI help has ended.
   Subscribe to get the AI tutor back." No button until payments exist. Dismissing it hides it for the
   browser session.
6. **Email.** `manage.py send_ai_access_emails`, run once a day. It writes one email per learner, once,
   recorded in a new `User.ai_access_emailed_at`. Skips staff, anyone who has ever had a subscription,
   inactive accounts and accounts with no email. The wording is owner-approved (in the plan, Task 5).
   - trial ends within the next 24 hours: "Your free AI help ends tomorrow."
   - trial already over (every existing account the first time it runs, or anyone a missed day skipped):
     "Your free AI help has ended."
   Both say the free courses keep their tutor, and that AI help comes back with a subscription. Neither
   names a price or says "no card needed".

## Look (Impeccable shape brief; boards on the design canvas)

Visual authority is DESIGN.md (Lit Instruments): Blue first, then Light and Dark, existing `--t-*` roles
only, phone type on the lesson-phone scale. The three parts are small changes inside an established
world, so they reuse its pieces rather than adding new ones.

**Job.** A learner whose AI help has ended, or anyone on a free course, opens the tutor and must see at
once that it hands out the card's own hints, not answers to their question, and that it's free. A
lapsed learner should also learn, once and calmly, why the AI is gone and how it comes back. Anti-goals:
nagging, a fake chat that ignores what was typed, anything that reads as an error or a lock.

**(a) The tutor panel in hint mode.**
- **Its own column (owner, 2026-12-08: "the chat interface should not obscure the editor").** On a wide
  screen (lesson container ≥ 1024px) the open panel is a 360px column on the left of the stage, 32px
  gap, full stage height, sticky at the top; the card moves into the space beside it instead of being
  covered. The robot stays in the bar, under the column. Closing the panel gives the card its full
  width back. This holds for the AI tutor too, not only hint mode: it is the chat's layout, whatever
  answers in it. Below 1024px there is no room for two columns, so the panel stays a sheet above the
  bar, as now.
- Title "Hints" in place of "Ask the tutor". The empty state says "Stuck? I'll show you this card's hints,
  one at a time."
- **No text box.** The form becomes one full-width secondary button, "Show a hint" (then "Next hint"),
  44px, `--t-wash` fill with the `--t-ring` edge, like the lesson's Hint button. It sends a fixed question
  ("Next hint") to the same endpoint. A box that invites a question the tutor won't read is the
  dishonest choice; a button says what will happen. (Plan Task 7 assumed the typed form stays: this
  replaces that, if approved.)
- Replies are tutor bubbles, as now. The closing line is the same bubble; the button stays and repeats it.
- No points note (hints are free). The "messages left today" line stays: server-served hints count toward the limit (puzzle hints, local since (a2), do not).
- **Upgrade note** (only when the hints are there because AI help ended, never on a free course): the
  panel's last row, `UPGRADE_NOTE` in `--t-text-s` at the note size, on a `--t-wash` band with an info
  icon, above the "left today" line. Words only: no button or link until payments exist. Not a coloured
  stripe, not error-red.
- Focus: opening the panel moves focus to the button (it was the text box). Escape and the rest are
  unchanged. Mod+Enter does nothing extra in hint mode.
- Phone (below 1024px): the panel fills the width above the bar; the button is full width.

**(a2) One hint sequence (owner, 2026-12-09, after the Impeccable critique).** This overrides the earlier
lines on the closing line and the pointer.
- The panel walks the card's own hints, never a second set. Where the card has a puzzle (`usePuzzle`:
  lesson `fill_blank_code`, `tap_build_code`, `multiple_choice_code`; the exercise page's puzzle; a step
  exercise's fill-in step) the panel button calls that puzzle's `hint()`, shows its message as a bubble,
  and uses the card button's own label ("Hint · 3 left", then "Show answer" for the third). A hint taken
  with the card's button or H appears in the panel too. These hints are local: no request, not gated by
  and not counted toward the daily limit.
- Where the card has no puzzle but stored hints (a lesson `interactive_exercise`, an exercise page's
  progressive hints and hint blocks with no puzzle, a step's plain or progressive hints), the panel asks
  the server, as before; `PUZZLE_POINTER` is gone, and puzzle cards return no stored hints.
- A card with no hints at all (reading, `quiz`, code example) says "There are no hints on this card." and
  shows no hint button. The upgrade note stays.
- The closing line is "That's all the hints I have for this one." for everyone, shown once per card after
  the last hint; a solved puzzle just loses the button. Either way, if the button had focus, focus moves to
  the panel's close button. No subscription clause: the upgrade note already says it. `SCRIPTED_PAID_END` and
  `SCRIPTED_FREE_END` become this one line.
- The log marks each card: a quiet divider row (muted, 13px) naming the card when the card changes.
- If the trial ends mid-session on a puzzle card, the server's scripted reply is not shown: the panel turns
  to hint mode with the local button focused and the upgrade note.

**(b) The site banner** (Layout, under the header, above `<main>`; not on `/exercises/*` or
`/step-exercises/*`, nor in lessons, which have no Layout).
- One row in the 1120 column: info icon, `UPGRADE_NOTE` in `--t-text-s` 15px, and a text button
  "Dismiss" (44px tall) at the end. `--t-wash` band with a `--t-edge` bottom rule, no shadow, no glow.
- `role="status"`. Dismiss hides it for the browser session (sessionStorage), and focus goes to `<main>`.
- Phone: the text wraps; Dismiss stays at the end of the row, top-aligned.

**(c) Course card and detail for a paid course with no price.** The card's side shows nothing where a
free course shows its "Free" tag; the detail page shows no price and no "Purchase required". A course
with a price set still shows it.

Boards: `ScriptedTutor` and `ScriptedTutorPhone` (the Blue lesson card with the hints panel open: a hint,
the closing line, the upgrade note), `UpgradeBanner` and `UpgradeBannerPhone` (Courses with the banner,
and a paid course card with no price).

## Out of scope

- Payments, and blocking paid course content for non-subscribers.
- Scheduling the daily runs (`send_ai_access_emails`, and `prune_tutor_chats` from before) on the server.
- Writing the free courses.

## Decisions (owner, 2026-12-08)

- The thin script on lessons (reading cards and quizzes get only the closing line) is acceptable; no new
  authoring field.
- Existing courses keep `is_free` as stored.
- Email wording approved.
- The three on-screen parts are shaped with Impeccable and drawn on the design canvas for approval
  before they are built, then critiqued, audited and polished after (plan Tasks 6 and 9).

## Calls I made (owner to check)

- Scripted replies come from the hints authors already write, not from a second set of canned answers.
- Scripted replies cost no lesson points.
- The free-course closing line doesn't sell the subscription.
- Email timing: a day before for new learners, "has ended" for accounts already past 3 days.
- The banner has no button until payments exist.
