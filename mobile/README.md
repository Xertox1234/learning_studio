# Learning Studio mobile app

A Flutter app for iPhone and Android. It is for two things: quick practice between lessons, and the forum. Full lessons stay on the website, and the app does not try to copy it.

There are three tabs: Practice, Forum and Inbox. Practice only says it is coming for now.

## Run it

You need Flutter 3.47.9 (the version CI pins), plus Xcode for the iPhone simulator or Android Studio for the Android one.

```bash
cd mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://localhost:8000/api/v1
```

`API_BASE_URL` is the Django backend, started as the root `CLAUDE.md` describes. The Android emulator reaches your computer at `http://10.0.2.2:8000/api/v1` instead. A release build stops at start-up without it.

## Signing in does not work yet

The sign-in code came with the project and uses Firebase. Learning Studio has no Firebase project and no endpoint that accepts a Firebase sign-in, so nobody can sign in yet. Whether to add those or to use the website's own accounts is still to be decided.

A debug build made without the `FIREBASE_*` values starts signed out, and its sign-in screen says why it cannot go further. `.env.example` lists the values. Never commit real ones, and never use another app's Firebase files.

The app also calls some addresses that this backend does not have: link previews, push devices, and changing or deleting an account. And it reads the signed-in account from the top level of `/auth/user/`, where this backend puts it inside `user` and leaves out the picture and bio, so the profile cannot load until one of the two changes.

## Checks

CI (`.github/workflows/mobile-ci.yml`) runs these:

```bash
flutter analyze
flutter test
dart run build_runner build      # after changing a @riverpod class; commit what it writes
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
