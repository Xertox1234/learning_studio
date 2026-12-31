import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:learning_studio_mobile/core/routing/app_router.dart';
import 'package:learning_studio_mobile/core/theme/app_theme.dart';
import 'package:learning_studio_mobile/core/theme/studio_theme.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_api.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_sync_store.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_unlock_store.dart';
import 'package:learning_studio_mobile/features/forum/models/models.dart';
import 'package:learning_studio_mobile/features/practice/services/play_sounds.dart';
import 'package:learning_studio_mobile/features/practice/services/video_film.dart';
import 'package:learning_studio_mobile/services/api_service.dart';
import 'package:learning_studio_mobile/services/auth_service.dart';
import 'package:learning_studio_mobile/services/user_profile_service.dart';

import '../../forum/support/forum_test_support.dart';
import 'fake_film.dart';
import 'practice_fixtures.dart';

/// One forum to post in, and one to read only.
final practiceForum = FakeForumApi()
  ..categories = const [
    ForumCategory(
      id: 1,
      description: '',
      icon: '',
      colour: '',
      hasUnread: false,
      links: [],
      slug: '',
      title: '',
      forums: [
        ForumBoard(
          id: 1,
          title: 'Questions',
          slug: 'questions',
          description: 'Ask anything',
          topicCount: 0,
          postCount: 0,
          canPost: true,
        ),
        ForumBoard(
          id: 2,
          title: 'News',
          slug: 'news',
          description: '',
          topicCount: 0,
          postCount: 0,
        ),
      ],
    ),
  ];

/// Keeps what was played instead of making a sound.
class FakeSoundPlayer implements SoundPlayer {
  final List<PlaySound> played = [];
  bool isBroken = false;

  @override
  Future<void> play(PlaySound sound) async {
    if (isBroken) throw StateError('no sound');
    played.add(sound);
  }

  @override
  Future<void> setFilmPlaying(bool playing) async {}
}

/// The app at the Practice tab, through its own router.
Future<GoRouter> pumpPractice(
  WidgetTester tester,
  FakePracticeApi api, {
  bool loggedIn = true,
  FakeSoundPlayer? sounds,
  FakeFilm Function()? film,
}) async {
  final container = ProviderContainer(
    overrides: [
      authServiceProvider.overrideWith(
        () => FakeAuthService(
          loggedIn: loggedIn,
          initial: loggedIn
              ? const AuthState(userId: '7', jwtToken: 'jwt')
              : null,
        ),
      ),
      apiServiceProvider.overrideWithValue(api),
      soundPlayerProvider.overrideWithValue(sounds ?? FakeSoundPlayer()),
      filmSourceProvider.overrideWithValue(
        (_) => film?.call() ?? FakeFilm(moves: true),
      ),
      forumApiProvider.overrideWithValue(practiceForum),
      forumUnlockStoreProvider.overrideWithValue(FakeForumUnlockStore()),
      forumSyncStoreProvider.overrideWithValue(InMemoryForumSyncStore()),
      userProfileServiceProvider.overrideWith(
        () => FakeUserProfileService(username: 'tester'),
      ),
    ],
  );
  addTearDown(container.dispose);
  // The provider is autoDispose: hold it before reading.
  container.listen(appRouterProvider, (_, _) {});
  final router = container.read(appRouterProvider);
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: MaterialApp.router(
        theme: AppTheme.build(Brightness.dark, AppDensity.cozy),
        routerConfig: router,
      ),
    ),
  );
  router.go(AppRoutes.practice);
  // The splash has a timer of its own.
  await tester.pump(const Duration(seconds: 1));
  await tester.pumpAndSettle();
  return router;
}

Future<void> tapOn(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
  await tester.tap(finder);
  await tester.pumpAndSettle();
}

Future<void> tapText(WidgetTester tester, String text) =>
    tapOn(tester, find.text(text).last);

/// Taps pieces that are not in the code yet. A piece's own place, once empty,
/// still holds its text, so the one to tap is a button.
Future<void> tapPieces(WidgetTester tester, List<String> pieces) async {
  for (final piece in pieces) {
    await tapOn(tester, find.widgetWithText(InkWell, piece).last);
  }
}

bool canPress(WidgetTester tester, String label) =>
    tester
        .widget<ButtonStyleButton>(
          find.ancestor(
            of: find.text(label),
            matching: find.bySubtype<ButtonStyleButton>(),
          ),
        )
        .onPressed !=
    null;
