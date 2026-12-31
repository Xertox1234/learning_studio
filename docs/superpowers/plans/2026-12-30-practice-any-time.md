# Practice Any Time Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the phone app's Practice tab two activities that are always there, quick puzzles and one-question films, with sound, and ten free rounds before the subscribe screen.

**Architecture:** The server makes each round, fixes its questions or film, and counts it; the app asks it to start one and reports progress. A new `PracticeFilm` snippet says which `LessonVideo`s are used. The app reuses the question widgets for puzzles and adds one film screen.

**Tech Stack:** Django 6.1, Wagtail 8.1, PostgreSQL; Flutter 3.47.9, Riverpod 3, go_router, `video_player ^2.14.1`, `audioplayers ^6.8.1`.

**Spec:** `docs/superpowers/specs/2026-12-30-practice-any-time-design.md`

## Global Constraints

- Ten free rounds in total, not a day. Alto's set never uses one. The three-day trial gives none extra.
- Finished and unfinished free rounds together never exceed ten. The number shown counts finished ones only.
- Only courses that are `live().public()` and `tutor_is_free`.
- Play writes nothing to `PracticeAnswer`.
- Puzzle kinds: `quiz`, `tap_build_code`, `multiple_choice_code`. Never `fill_blank_code`.
- No price in the app's code or words, and no promise about one.
- Alto is always the moving `Alto` widget.
- Nothing is told by sound alone. Tap targets are at least 44 points high.
- App copy is exactly as the spec quotes it.
- No new films. No film with the old Tinker, Spotter or Rigger.
- Settings prefix for every `manage.py` call: `DJANGO_SETTINGS_MODULE=learning_community.settings.development .venv/bin/python manage.py`. Docker must be running. Written below as `manage.py`.
- Never commit `.superpowers/`, `mobile/ios/Podfile.lock` or `mobile/ios/Runner.xcworkspace/`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Each part ends in one pull request, after one `/code-review` pass and the CI steps for what it touches. Merging is asked each time, and the next part starts from `main` once it is merged.

## Review Focus

1. The app is killed halfway through a round: it goes on at the first unsolved puzzle, and "first time" still counts the earlier ones (Tasks 2 and 5).
2. A second tap while a round is starting: one round, one screen (Task 5).
3. A question the app cannot read: it is passed over and the round can still be finished (Task 5).
4. A finish that could not be sent, then someone else signs in: it is never sent under their account (Task 4).
5. A phone call or a switch to another app during a film: it pauses, and stays paused on return (Task 8).

## Files

Server:
- `apps/blog/models.py`: `CourseChapter.short_title`, new snippet `PracticeFilm`
- `apps/blog/lesson_videos.py`: `asks_as_quiz`
- `apps/blog/management/commands/add_recap_films.py`: one `PracticeFilm` for each lesson recap
- `apps/learning/models.py`: `PracticeRound`
- `apps/api/services/play.py`: what is chosen, starting and progress
- `apps/api/views/play.py`, `apps/api/urls.py`: three routes
- `apps/users/account.py`: rounds go with the account
- Tests: `apps/api/tests/test_play.py`, `apps/blog/test_practice_films.py`

App, under `mobile/lib/features/practice/`:
- `models/play.dart`: `PlayOverview`, `PlaySubject`, `PlayRound`, `PlayFilm`
- `services/play_service.dart`: reading, starting, `RoundProgress`
- `services/play_sounds.dart`: effects, vibration and their switch
- `widgets/any_time.dart`: the "Any time" part of the tab
- `widgets/question_view.dart`: the quiz-or-puzzle choice and the step bar, taken out of `practice_set_screen.dart`
- `widgets/round_end.dart`: "done" and subscribe pages
- `screens/puzzle_round_screen.dart`, `screens/film_round_screen.dart`

---

# Part 1: the server (pull request 1)

### Task 1: Which films are in practice

**Files:** Modify `apps/blog/models.py`, `apps/blog/lesson_videos.py`. Create `apps/blog/management/commands/add_recap_films.py`, a migration (`manage.py makemigrations blog`). Test: `apps/blog/test_practice_films.py`.

**Interfaces — Produces:**
- `CourseChapter.short_title: CharField(max_length=20, blank=True)`, in its panels. The importer does not touch it.
- `PracticeFilm`: `video` (OneToOne `LessonVideo`, CASCADE), `chapter` (FK `CourseChapter`, CASCADE, `related_name="practice_films"`), `lesson` (FK `LessonPage`, null, blank, SET_NULL; empty for a puzzle clip), `position: PositiveIntegerField(default=0)`, `in_use: BooleanField(default=True)`. Ordering `["position", "pk"]`. A registered snippet.
- `asks_as_quiz(asks: str) -> dict[str, Any] | None`: `{"question": str, "options": list[str], "correct": int}`; None unless there is a question, two or more answers and exactly one starred.

- [ ] **Step 1: Write the failing tests**

```python
def test_asks_as_quiz(self):
    self.assertEqual(
        asks_as_quiz("What is missing?\n* href\nsrc\n\nalt"),
        {"question": "What is missing?", "options": ["href", "src", "alt"], "correct": 0},
    )
    for bad in ("", "Only a question", "Q\na\nb", "Q\n* a\n* b", "Q\n* a"):
        self.assertIsNone(asks_as_quiz(bad))

def test_a_film_without_a_question_is_refused(self):
    # full_clean() of a PracticeFilm whose video has no stop_at or no readable asks
    # raises ValidationError on "video".

def test_a_lesson_of_another_course_is_refused(self):
    # raises ValidationError on "lesson".

def test_add_recap_films(self):
    # A course with two lessons in chapters, the first with a recap_video:
    call_command("add_recap_films", "html")
    film = PracticeFilm.objects.get()
    self.assertEqual((film.video, film.chapter, film.lesson), (recap, chapter, lesson))
    self.assertEqual(film.position, lesson.lesson_number)
    # A second run adds nothing, and leaves in_use=False and a changed position alone.
```

Use `make_video` from `apps/blog/test_lesson_videos.py`.

- [ ] **Step 2: Run them.** `manage.py test apps.blog.test_practice_films`. Expected: ImportError.
- [ ] **Step 3: Implement** the field, model, `clean`, `asks_as_quiz` (tidy with the existing `_tidy`) and the command `add_recap_films <course slug>`. The command prints how many were added and skips lessons with no chapter, naming them.
- [ ] **Step 4: Run the tests again.** Expected: PASS. Then `manage.py makemigrations --check --dry-run`: "No changes detected".
- [ ] **Step 5: Commit** `feat(practice): choose the films for practice in Wagtail`.

### Task 2: Rounds

**Files:** Modify `apps/learning/models.py`, `apps/users/account.py`. Create `apps/api/services/play.py`, a migration for `learning`. Test: `apps/api/tests/test_play.py`, `apps/api/tests/test_account.py`.

**Interfaces — Consumes:** `PracticeFilm`, `asks_as_quiz`. **Produces:**

```python
class PracticeRound(models.Model):  # apps/learning/models.py
    id: UUIDField(primary_key, default=uuid4)
    user: FK(User, CASCADE, related_name="practice_rounds")
    activity: CharField  # "puzzles" | "film"
    subject: CharField(max_length=20)  # "mix" or a chapter's id
    questions: JSONField(default=list)  # PracticeQuestion ids, in order
    film: FK("blog.PracticeFilm", null=True, on_delete=SET_NULL)
    counts: BooleanField  # started without a subscription
    solved: PositiveSmallIntegerField(default=0)
    first_time: PositiveSmallIntegerField(default=0)
    created_at: DateTimeField(auto_now_add=True)
    finished_at: DateTimeField(null=True)
    # UniqueConstraint(user, activity, subject) where finished_at is null
    # Property `length`: len(questions), or 1 for a film.

# apps/api/services/play.py
FREE_ROUNDS = 10
MIX = "mix"
class Subject(NamedTuple): id: str; title: str; puzzles: bool; films: bool
class Started(NamedTuple): round: PracticeRound | None; finish_first: bool
def has_unlimited_rounds(user: User) -> bool
def free_rounds_left(user: User) -> int | None   # None: unlimited
def subjects(user: User) -> list[Subject]        # Mix first; empty when nothing exists
def start(user: User, activity: str, subject: str) -> Started
def progress(user: User, round_id: UUID, solved: int, first_time: int) -> PracticeRound | None
def pick_five(fresh: list[PracticeQuestion], old: list[PracticeQuestion]) -> list[PracticeQuestion]
```

Decisions:
- `has_unlimited_rounds`: `is_staff`, or `subscribed_until` in the future. Not `can_use_ai`, which includes the trial.
- `start` runs in `transaction.atomic()` with `User.objects.select_for_update()` on the user's row, in this order: (1) the unfinished round of this activity and subject, if still playable; (2) unlimited: a new one, `counts=False`; (3) fewer than ten rounds with `counts=True`: a new one; (4) the oldest playable unfinished round with `counts=True`, and `finish_first=True`; (5) `Started(None, False)`.
- A round is not playable when any of its questions is retired or gone, its film is gone or not `in_use`, or its course is closed. Such a round is deleted, and `start` begins again.
- `start` returns `Started(None, False)` when the subject has nothing for the activity. An unknown subject is the same.
- `progress` locks the round. `solved` and `first_time` only rise, and are capped at `length`. `solved == length` sets `finished_at` once. None for someone else's round or an unknown one.
- A question belongs to the chapter whose `CourseSkill.slug` is its `skill`; one with no chapter is left out.
- A question or film counts as played when any round of this user holds it, and its time is the latest such round's `created_at`.
- `pick_five`: from `fresh`, up to 2 code puzzles and 3 quizzes, in order; then any other `fresh`; then `old`. Laid out quiz, code, quiz, code, quiz as far as they go.
- Mix for puzzles: the first chapter of each course and every chapter with a finished lesson (`progress_records__user`). While those hold nothing fresh, add the next chapter in order.
- Mix for films, unseen first: films with no `lesson`, then those whose lesson is finished, then the rest by `position`; after them the seen ones, oldest first. A subject: all its films, unseen by `position`, then seen.
- `Subject.title` is `short_title or title`.

- [ ] **Step 1: Write the failing tests**, on `PracticeCase` from `test_practice.py`. Helper `play(activity="puzzles", subject="mix")` starts a round and finishes it.

```python
def test_ten_rounds_then_none(self):
    for left in range(10, 0, -1):
        self.assertEqual(play.free_rounds_left(self.learner), left)
        self.play()
    self.assertEqual(play.free_rounds_left(self.learner), 0)
    self.assertEqual(play.start(self.learner, "puzzles", "mix"), Started(None, False))

def test_quitting_costs_nothing_and_returns_the_same_round(self):
    first = play.start(self.learner, "puzzles", "mix").round
    self.assertEqual(play.start(self.learner, "puzzles", "mix").round, first)
    self.assertEqual(play.free_rounds_left(self.learner), 10)

def test_open_rounds_cannot_pass_ten(self):
    # 9 finished, 1 open in Mix. Starting a chapter gives the open one:
    self.assertEqual(play.start(self.learner, "puzzles", chapter), Started(open_round, True))
    # Finish it: the next start is Started(None, False), and 10 rounds exist.
```

Also, one test each, named for what it proves:
  - a subscriber's and a staff member's rounds have `counts=False`, and `free_rounds_left` is None
  - a new account inside its three trial days has 10, not None
  - a lapsed subscriber who finished 4 free and 20 paid rounds has 6 left
  - a round opened free is finished after subscribing, and one opened as a subscriber after lapsing
  - a retired question, a film taken out of use and a closed course each give a new round, and the number left is unchanged
  - progress: `solved=3, first_time=2`, then a late `solved=1, first_time=1`, leaves 3 and 2; finishing twice keeps the first `finished_at`
  - another user's round gives None
  - two starts at once (`TransactionTestCase`, two threads, at 9 finished) make one round
  - no `fill_blank_code`, no retired, no priced course, no private course
  - `pick_five` with 5 quizzes and 5 code gives types quiz, code, quiz, code, quiz; with 1 code gives 4 quizzes and 1 code; with 3 fresh and 5 old gives all 3 fresh
  - Mix keeps to chapter one until it is all played, then opens chapter two; a finished lesson in chapter three adds that chapter at once
  - film order in Mix and in a subject, as above
  - playing leaves `choose_set(user)`'s questions unchanged and `PracticeAnswer` empty
  - deleting the account deletes its rounds (a new test in `test_account.py`, through the delete route)

- [ ] **Step 2: Run them.** `manage.py test apps.api.tests.test_play`. Expected: ImportError.
- [ ] **Step 3: Implement** the model, `play.py`, and add `PracticeRound` to `_delete_private_rows`.
- [ ] **Step 4: Run** `apps.api.tests.test_play apps.api.tests.test_practice apps.api.tests.test_account`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(practice): rounds of puzzles and films, ten of them free`.

### Task 3: The routes

**Files:** Create `apps/api/views/play.py`. Modify `apps/api/urls.py`. Test: `apps/api/tests/test_play.py`, `test_query_performance.py`.

**Interfaces — Produces** (all `IsAuthenticated`, rate-limited like `practice.py`: GET 60/m, start 30/m, progress 120/m):

```
GET  /api/v1/learning/play/
  {"free_rounds_left": 7 | null, "has_finished_lesson": true,
   "subjects": [{"id": "mix", "title": "Mix", "puzzles": true, "films": true}, ...]}

POST /api/v1/learning/play/rounds/        {"activity": "puzzles" | "film", "subject": "mix"}
  {"free_rounds_left": 7 | null, "finish_first": false, "round": ROUND | null}

POST /api/v1/learning/play/rounds/<uuid>/ {"solved": 5, "first_time": 4}
  {"finished": true, "free_rounds_left": 6 | null}      404 when there is no such round

ROUND = {"id", "activity", "subject", "solved", "first_time", "length",
         "cards": [...as practice_set, with "skill"],       # [] for a film
         "film": null | {"title", "src", "poster", "captions", "transcript": [..],
                 "ending_transcript": [..], "stop_at": 6.6, "wrong_hint": "",
                 "question", "options": [..], "correct": 0}}
```

`src`, `poster` and `captions` are absolute (`request.build_absolute_uri`, which leaves an R2 address as it is). `round: null` with `free_rounds_left: 0` means subscribe; with any other number it means there is nothing to play.

- [ ] **Step 1: Write the failing tests:** the exact JSON of each route for one puzzle round and one film round; 401 for a visitor on all three; 400 for `activity: "chess"` and for `solved: -1`; 404 for another user's round; the 31st start in a minute is 429 (`frozen_ratelimit_clock`). In `test_query_performance.py`, the query counts of GET and start are the same with 1 and with 4 chapters.
- [ ] **Step 2: Run** `manage.py test apps.api.tests.test_play`. Expected: 404s.
- [ ] **Step 3: Implement** the views, using `practice.as_stream` and `serialize_streamfield` for `cards`.
- [ ] **Step 4: Run** the two test modules, then the whole backend suite, `mypy` and `pre-commit run --all-files` twice. Expected: all pass.
- [ ] **Step 5: Try it locally:** `migrate`, `add_recap_films <the HTML course's slug>` (expected: 25 added), and set the short titles Text, Lists, Links and Pictures in Wagtail. Fetch the GET route as the test user: Mix and four subjects, all with both activities.
- [ ] **Step 6: Commit** `feat(api): routes for practice at any time`. `/code-review`, fix what is real, push, open pull request 1.

---

# Part 2: puzzles, sound and the limit (pull request 2)

### Task 4: The app's data

**Files:** Create `models/play.dart`, `services/play_service.dart`. Test: `mobile/test/features/practice/play_service_test.dart`; extend `support/practice_fixtures.dart` with `FakePlayApi`.

**Interfaces — Produces:**

```dart
enum PlayActivity { puzzles, film }
class PlaySubject { final String id, title; final bool puzzles, films; bool has(PlayActivity a); }
class PlayOverview { final int? freeRoundsLeft; final bool hasFinishedLesson; final List<PlaySubject> subjects; }
class PlayFilm { final String title, src, poster, captions, question, wrongHint;
  final List<String> transcript, endingTranscript, options; final Duration stopAt; final int correct; }
class PlayRound { final String id, subject; final PlayActivity activity;
  final int solved, firstTime, length;
  final List<PracticeCard?> cards;   // null: this app cannot show it
  final PlayFilm? film; }
class PlayStart { final int? freeRoundsLeft; final bool finishFirst; final PlayRound? round; }

@riverpod Future<PlayOverview> playOverview(Ref ref, String? viewer);   // settles RoundProgress first
@Riverpod(keepAlive: true) class PlaySubjectChoice  // String, "mix" at first
@Riverpod(keepAlive: true) RoundProgress roundProgress(Ref ref);

class RoundProgress {
  Future<PlayStart> start(PlayActivity activity, String subject);
  /// Never throws. Returns the free rounds left as far as the phone knows.
  Future<int?> report(PlayRound round, {required int solved, required int firstTime, required int? leftBefore});
  Future<void> settle();
}
```

Decisions: `report` waits at most 5 seconds. Reports that failed wait as in `PracticeAnswers.retryWaits`; only the newest of each round is kept. A *finish* that failed is also written to secure storage under `practice_unsent_rounds`, with the viewer's id, and sent by the next `settle()` of that same viewer. A 4xx other than 429 is dropped. `report` returns the server's number, or `leftBefore - 1` when a finish could not be sent. The overview subtracts unsent finishes of this viewer.

- [ ] **Step 1: Write the failing tests:** parsing each answer of Task 3, an unreadable card becoming null, null `free_rounds_left`; a failed finish is retried after 2 seconds; it survives a new `RoundProgress` on the same storage; another viewer never sends it and still finds it kept; with one unsent finish an overview of 7 reads 6; a 404 is dropped.
- [ ] **Step 2: Run** `flutter test test/features/practice/play_service_test.dart`. Expected: does not compile.
- [ ] **Step 3: Implement,** then `dart run build_runner build`.
- [ ] **Step 4: Run the test again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): read and report rounds`.

### Task 5: The tab, the puzzle round and its ends

**Files:** Modify `practice_screen.dart`, `screens/practice_set_screen.dart`, `core/routing/app_router.dart`, `features/legal/legal_links.dart` (its opener, shared). Create `widgets/question_view.dart`, `widgets/any_time.dart`, `widgets/round_end.dart`, `screens/puzzle_round_screen.dart`. Test: `any_time_test.dart`, `puzzle_round_test.dart`; `practice_screen_test.dart` changes with the copy.

**Interfaces — Consumes:** Task 4. **Produces:**

```dart
class QuestionView extends StatelessWidget   // card, onChecked, onContinue, onAskForum
class StepBar extends StatelessWidget        // index, length (was _Progress)
class RoundsBar extends StatelessWidget      // left; ten steps, read out as "7 of 10 free rounds left"
class RoundDone extends StatelessWidget      // title, left, activity, onAnother, onOther (null: not offered), onDone
class SubscribePage extends StatelessWidget  // justFinished
Future<void> openSitePage(BuildContext context, String path);
AppRoutes.practiceRound = '/practice/round'  // extra: PlayStart
```

Decisions:
- `AnyTime` starts the round itself and pushes `practiceRound` only once it has it. Both activities are disabled meanwhile, and the one tapped shows a spinner. A failure is a snack bar with the `ApiException`'s message.
- What the start gave decides the page: `round == null && freeRoundsLeft == 0` is `SubscribePage(justFinished: false)`; `round == null` otherwise refreshes the tab; else the round's own activity decides the screen, whatever was tapped. `finishFirst` shows "Finish this one first" at the top of that screen until the first answer.
- `AnyTime` always asks the server, also at 0 left, so an open round can still be finished.
- The puzzle screen begins at `round.solved` and passes over null cards, which count as solved but not as first time. It reports after every solved puzzle.
- After the finish: `left == 0` is `SubscribePage(justFinished: true)`; otherwise `RoundDone`.
- When the app returns to the front, the tab refreshes `playOverviewProvider` (`AppLifecycleListener`).
- The two providers are watched apart, so either half can fail alone. "Skills in this set" leaves the tab.
- Signed out, the message is "Quick puzzles and short films, and a few questions from the lessons you have finished on the website."
- Films stay disabled in this part through `const filmsInPlay = false` in `any_time.dart`, with "Coming soon"; Task 8 removes it.

- [ ] **Step 1: Write the failing widget tests,** through the real router as `practice_screen_test.dart` does:
  - nothing due and 7 left: "You're up to date. Alto will bring skills back when it's time.", "7 free rounds left", chips Mix, Text, Lists, Links, Pictures, and both activities
  - no finished lesson: "Finish a lesson on the website and Alto will pick practice for you."
  - a subscriber sees neither the bar nor the number
  - a subject with no films: that activity is disabled and says "None for Lists yet"
  - no subjects at all: no "Any time"
  - the practice set fails: "Any time" still starts a round; the overview fails: Alto's set still starts
  - Lists chosen, then another tab and back: still Lists
  - two fast taps on "Quick puzzles": one start request, one screen
  - a round at `solved: 2, first_time: 1`: opens at "3 of 5"; all right from there ends in "Four of five first time" and "6 free rounds left"
  - five of five: "All five first time"; a hint used: not first time
  - a null card in the middle: the other four finish the round
  - `finish_first`: "Finish this one first"
  - the tenth: "That was your tenth free round", "The practice Alto picks for you is still free.", "Back to Practice"
  - none left: "No free rounds left", and a tap gives "You've played your ten free rounds"
  - "See the plans" opens `/subscribe` on the API's host (`openSitePage`'s address, as `legalUri` is tested)
  - nothing overflows on the small phone of `support/phones.dart` at the largest text size
- [ ] **Step 2: Run them.** Expected: does not compile.
- [ ] **Step 3: Move** `_Progress` and the card switch into `question_view.dart`; the old practice tests still pass. Then implement the rest.
- [ ] **Step 4: Run** `flutter analyze` and `flutter test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(mobile): puzzles at any time, and the ten free rounds`.

### Task 6: Sound and vibration

**Files:** Create `services/play_sounds.dart`, `mobile/assets/sounds/{tick,place,lift,right,wrong,done}.wav`, `/Volumes/U34Bolt/learning_studio/keep/practice-sounds/make.mjs`. Modify `pubspec.yaml`, `quiz_question.dart`, `piece_bank.dart`, `puzzle_code.dart`, `practice_set_screen.dart`, `puzzle_round_screen.dart`, `settings_screen.dart`. Test: `play_sounds_test.dart`.

**Interfaces — Produces:**

```dart
enum PlaySound { tick, place, lift, right, wrong, done }
abstract class SoundPlayer { Future<void> play(PlaySound sound); }   // faked in tests
final soundPlayerProvider = Provider<SoundPlayer>(...);
@Riverpod(keepAlive: true) class SoundSetting    // bool, on at first, key 'practice_sounds'; as LiveUpdatesSetting
void playEffect(WidgetRef ref, PlaySound sound); // sound if the switch is on, vibration always; never throws
class SoundSwitch extends ConsumerWidget         // the button at the top of the question screens
```

Decisions: vibration is tick = `lightImpact`, right and done = `mediumImpact`, wrong = `lightImpact` twice 90 ms apart, place and lift none. Sounds use an `AudioContext` that respects the silent switch and mixes with other audio, set on the effect players only. The six are loaded once; each is under 1 second, `done` under 1.5, peak at most -6 dBFS.

- [ ] **Step 1: Make the sounds** with the `pluck` and `tick` voices of `keep/social-puzzles/source/kit/score.mjs`: tick; a soft knock, and the same falling; three rising notes; two low soft notes; the rising notes, longer. Put them and a page that plays each in `keep/practice-sounds/`.
- [ ] **Step 2: STOP. The owner listens and approves.** Nothing is copied into the app before that.
- [ ] **Step 3: Write the failing tests** with a fake player and a mock of `SystemChannels.platform`: choosing an answer is tick; placing, taking out; right; wrong; the fifth puzzle is `done` and not also `right`; the switch off gives no sound but still vibrates; the switch is remembered; Alto's set sounds too; a player that throws breaks nothing.
- [ ] **Step 4: Implement.** Add `audioplayers: ^6.8.1`. The switch is also in Settings, under "PRACTICE": "Sound effects".
- [ ] **Step 5: Run** analyze, all tests and `flutter build apk --debug`. Expected: all pass.
- [ ] **Step 6: Look at it** in the iPhone simulator against the local server: every state of Task 5, light and dark, largest text, Reduce Motion, VoiceOver labels. Update `mobile/README.md` ("Practice").
- [ ] **Step 7: Commit** `feat(mobile): sound and vibration in practice`. `/code-review`, fix, push, open pull request 2.
- [ ] **Step 8: The owner tries it on a phone:** effects, the silent switch, music playing behind it, vibration.

---

# Part 3: films in the app (pull request 3)

### Task 7: The film player

**Files:** Create `services/film_player.dart`. Modify `pubspec.yaml`. Test: `film_player_test.dart`.

**Interfaces — Produces:**

```dart
enum FilmStage { loading, ready, playing, paused, asking, ending, ended, failed }
class FilmPlayer extends ChangeNotifier {
  FilmPlayer(PlayFilm film, {FilmSource Function(PlayFilm)? source});
  FilmStage get stage; double get aspectRatio; String get caption;
  Future<void> load(); void play(); void pause();
  void skipToQuestion(); void playEnding();
}
```

`FilmSource` is a thin interface over `VideoPlayerController`, so that tests need no video.

Decisions: reaching `stopAt` pauses, seeks to exactly `stopAt` and gives `asking`; nothing but `playEnding` leaves `asking`. Position is polled every 50 ms while playing, because the controller's own updates are too far apart. Captions are read with `WebVTTCaptionFile`; if they can't be loaded, the film still plays. The film's audio uses `mixWithOthers: false`, so it is heard on silent and pauses other sound.

- [ ] **Step 1: Write the failing tests** with a fake source: the order of stages; a jump past `stopAt` is brought back; `play()` while asking does nothing; `skipToQuestion` before the stop; missing captions still reach `ready`; a load error is `failed`, and `load()` again can succeed; dispose while loading throws nothing.
- [ ] **Step 2: Run,** see it fail. **Step 3: Implement,** adding `video_player: ^2.14.1`. **Step 4: Run,** PASS.
- [ ] **Step 5: Commit** `feat(mobile): play a film that stops at its question`.

### Task 8: The film screen

**Files:** Create `screens/film_round_screen.dart`. Modify `widgets/any_time.dart`, `core/routing/app_router.dart`. Test: `film_round_test.dart`.

**Interfaces — Consumes:** `FilmPlayer`, `RoundProgress`, `RoundDone`, `SubscribePage`, `playEffect`.

Decisions:
- `aspectRatio < 1` fills the screen, with the question sheet over the bottom third; wider sits at the top with the question under it. The sheet scrolls when the text is large, and never covers more than 60%.
- The report (`solved: 1`, `first_time: 1` only when the first answer was right) goes out when the ending starts. The end page comes at `ended`.
- Titles: "Got it"; "Got there" after a wrong answer; "Now you know" after "Just show me".
- Captions start on when the phone's own caption setting is on. Flutter does not expose it, so add a method channel `learning_studio/captions` with one method, `enabled`: `UIAccessibility.isClosedCaptioningEnabled` in `AppDelegate.swift`, `CaptioningManager.isEnabled` in `MainActivity.kt`; a failure counts as off. The learner's own choice lasts while the app is open.
- With `disableAnimations`, the film waits at `ready` for Play.
- `AppLifecycleListener`: any state but `resumed` pauses, and nothing resumes by itself.
- When it stops, the question is announced (`SemanticsService`) and takes focus.
- Controls sit inside the safe area with a dark backing, 44 points or more: close, pause or play, captions; "Skip to the question" before the stop.

- [ ] **Step 1: Write the failing widget tests:** a right answer; wrong, with its hint, then right; "Just show me"; the three titles; `first_time` sent as 1, 0 and 0; the finish is sent once, when the ending starts; closing before the question sends nothing; "The film could not be played" with Try again and Close, and nothing sent; Reduce Motion waits for Play; captions follow the channel's answer; going to the background pauses and coming back stays paused; upright and wide layouts on the small phone at the largest text; "Another round" starts another film; the tenth gives the subscribe page.
- [ ] **Step 2: Run,** see it fail. **Step 3: Implement,** and remove `filmsInPlay`. **Step 4: Run** analyze, all tests, `flutter build apk --debug`. Expected: all pass.
- [ ] **Step 5: Look at it** in the simulator with three recaps. Check that effects still obey the silent switch after a film (the two packages share the phone's one audio session); if they don't, set the effects' `AudioContext` again when the film screen closes.
- [ ] **Step 6: Commit** `feat(mobile): watch a film and answer its question`. `/code-review`, fix, push, open pull request 3. The owner tries sound on a phone.

---

# Part 4: the five puzzle clips (pull request 4)

### Task 9: Cut, caption and load them

**Files:** Create `content/practice_films/{films.json,README.md,captions/*.vtt}`, `scripts/cut_practice_films.sh`, `apps/blog/management/commands/load_practice_films.py`. Test: `apps/blog/test_practice_films.py`. Films go to `/Volumes/U34Bolt/learning_studio/keep/practice-films/`, never into git.

**Interfaces — Produces:** `manage.py load_practice_films <course slug> <folder> [--dry-run]`: creates or updates each `LessonVideo` (slug `practice-<slug>`) and its `PracticeFilm` with no `lesson`, through `full_clean()`, all or nothing. The chapter is found by its title.

Keep 0 to "Stop", then "Go on" to "End" (seconds in the original); `stop_at` is "Stop" minus 0.05.

| Clip | Stop | Go on | End | Chapter | Question, answers (* right) | Hint |
|---|---|---|---|---|---|---|
| 6, new opening | 5.40 | 8.50 | 19.55 | Links | Which # breaks the link? / The one in href / * The one in id | A link needs its #. Does the place it goes to? |
| 8 | 8.42 | 11.35 | 20.50 | Pictures | How many floors down is Bread? / One / * Two / None | Count each br tag, also the one with a slash. |
| 9 | 4.55 | 7.80 | 16.55 | Pictures | What is missing from wheel.jpg? / * The letter s / A slash / The word alt | Compare it with the name on the sign. |
| 10 | 6.50 | 9.55 | 22.05 | Lists | Which swap gives the list numbers? / * u for o / l for n / i for o | You want an ordered list. |
| 11 | 6.60 | 10.00 | 19.05 | Links | What is missing from the link? / * href / src / alt | Where should the link go? |

- [ ] **Step 1: Write the failing test** for the command: a dry run writes nothing; a run makes one film; a second run changes it in place; one bad film among two writes neither.
- [ ] **Step 2: Run, implement, run.** Expected: PASS.
- [ ] **Step 3: Cut** with ffmpeg to 720x1280 H.264 and AAC with `+faststart`, a 20 ms sound fade on each side of the join, and a JPEG poster at 1.5 s. Captions come from the words in `keep/social-puzzles/source/p8, p10, p11, p12, p13/words.txt`, times moved for the cut.
- [ ] **Step 4: Check each file:** no countdown number, no "Follow" on screen or in the sound, no word cut in half, and the last frame before the stop shows the whole code. Move a cut by up to 0.3 s where one fails, and change the table.
- [ ] **Step 5: STOP. The owner watches the five with their questions** (put them in `U34Bolt/learning_studio/watch/waiting/` and run `refresh.py`) and approves the wording.
- [ ] **Step 6: Load them locally** and play all five in the simulator: the answers never cover the code or the speaker's face.
- [ ] **Step 7: Commit** `feat(practice): five puzzle clips`. `/code-review`, fix, push, open pull request 4.
