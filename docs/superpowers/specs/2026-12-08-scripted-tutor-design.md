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
   count toward the daily message limit, and they never cost lesson points.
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
