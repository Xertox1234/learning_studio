# Learning Studio mobile app

A Flutter app for iPhone and Android. It is for two things: quick practice between lessons, and the forum. Full lessons stay on the website, and the app does not try to copy it.

There are three tabs: Practice, Forum and Inbox.

## Run it

You need Flutter 3.47.9 (the version CI pins), plus Xcode for the iPhone simulator or Android Studio for the Android one.

```bash
cd mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://localhost:8000/api/v1
```

`API_BASE_URL` is the Django backend, started as the root `CLAUDE.md` describes. The Android emulator reaches your computer at `http://10.0.2.2:8000/api/v1` instead. A release build stops at start-up without it.

## Signing in

People sign in with the email and password they use on the website, and can create the same account in the app. The app sends them to `/api/v1/auth/app/`, gets two tokens back and keeps them in the phone's secure storage. `docs/AUTHENTICATION_SYSTEM.md` in the repository root describes those addresses. "Forgot password?" opens the website's own page.

To try it on your computer, create a user as the root `CLAUDE.md` describes and sign in with that email.

## Practice

A set is up to five questions, chosen by the backend from lessons the learner has finished (`apps/api/views/practice.py`). There are quizzes, puzzles where you tap pieces into gaps, and puzzles where you type into them. The app grades them itself and sends the first try of each question.

- Reading and grading a puzzle must match the website (`parse.ts` and `grade.ts` in `frontend/src/components/`). `test/features/practice/puzzle_test.dart` runs both the website's own examples and every question in the HTML course's pool.
- A right answer after a hint does not count as known, the same as on the website.
- **Any time.** Below Alto's set are rounds of two kinds: "Three quick jobs", a session with the talking tutors, and five puzzles on a subject the member chooses. Ten rounds are free, and then they are for subscribers. The server chooses what is in a round and keeps count (`apps/api/services/play.py`); `services/play_service.dart` reads and reports. A finish that could not be sent is kept on the phone and sent later.
- **Sessions.** The website's page at `/practice-session/` plays them, in a web view over the whole screen (`services/session_page.dart`, `screens/session_round_screen.dart`). The app hands it the session's script and is told how far the learner is; the sign-in never goes in, and the web view opens no other address. So a change to how a session looks or plays is made in `frontend/src/practice/` and needs no new app. The page comes from the site's build: run `npm run build` in `frontend/` first, or you get "This could not be opened".
- The app never names a price or sells anything. "See the plans" opens the website.
- **Sounds.** The six in `assets/sounds/` were made with ElevenLabs and approved by the owner. `services/play_sounds.dart` plays them with a vibration; the switch at the top of a question and in Settings stops the sounds only. They are silent when the phone is, and never pause other audio. A simulator can't show any of that, so try a change on a real phone.
- To have something to practise on your computer: import a course, publish it, load its questions with `manage.py load_pool content/courses/html`, and finish a lesson on the website with the same account. Without a finished lesson Alto has nothing for you, but the puzzles below are there.

## Wide screens

The pages are designed for a phone held upright. On an iPad, an unfolded phone or a phone on its side, every page is a column 600 wide in the middle of the screen (`lib/shared/widgets/page_column.dart`). The router puts each page in that column, so a new page needs nothing. A page that has to reach the edges of the screen, as a session does, says `fillsScreen` on its route. There is no layout of its own for a tablet.

A session asks for an upright screen. An iPad, and an Android screen 600 wide or more, do not obey that, so there a session can be played sideways.

## What does not work yet

- **Notifications on the phone itself.** Replies, mentions, quotes and accepted answers appear in the Inbox. Alerts outside the app need a Firebase project (the `FIREBASE_*` values in `.env.example`) and a `push-devices/` address on the backend; without them the app says phone alerts are not ready. Never commit real values, and never use another app's Firebase files.
- **Changing or deleting an account.** The backend has no address for either. Apple requires an app that creates accounts to delete them too, so this has to exist before the App Store.
- **Live replies in the forum.** The backend cannot send them yet, so the "Live updates" switch is hidden. Pull down to see new replies. Build with `--dart-define=FORUM_LIVE_UPDATES=true` once it can.
- **Link previews** in forum posts. The backend has no address for them, so a link shows as a plain link.

## Checks

CI (`.github/workflows/mobile-ci.yml`) runs these:

```bash
flutter analyze
flutter test
dart run build_runner build      # after changing a file that has @riverpod in it, a provider's body too; commit what it writes
flutter build apk --debug
```

## Where things are

- `lib/config/`: the theme and text-density choices
- `lib/core/theme/`: the three palettes (Light, Dark, Ultra Dark). A test compares them with `frontend/src/styles/tokens.css`, so a colour changed on the website has to change here too.
- `lib/core/routing/`: the tabs and every address in the app
- `lib/features/`: one folder for each part of the app
- `lib/services/`: the API client, sign-in and push messages
- `test/support/`: shared test helpers

## Where it came from

The project was copied from `plant_community_mobile/` in [plant_id_community](https://github.com/Xertox1234/plant_id_community) at commit `b84b385`, and the plant features were removed. Both apps use the same forum package.

Comments that mention a todo number, an `F` number or a section of a spec refer to files in that repository, not in this one. They are kept because they explain why the code is the way it is.
