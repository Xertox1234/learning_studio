import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:learning_studio_mobile/core/routing/app_router.dart';
import 'package:learning_studio_mobile/features/auth/login_screen.dart';
import 'package:learning_studio_mobile/features/auth/register_screen.dart';
import 'package:learning_studio_mobile/features/auth/return_address.dart';
import 'package:learning_studio_mobile/features/forum/forum_screen.dart';
import 'package:learning_studio_mobile/features/forum/screens/forum_thread_screen.dart';
import 'package:learning_studio_mobile/features/forum/screens/forum_unlock_screen.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_api.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_sync_store.dart';
import 'package:learning_studio_mobile/features/practice/practice_screen.dart';
import 'package:learning_studio_mobile/features/profile/profile_screen.dart';
import 'package:learning_studio_mobile/services/auth_service.dart';
import 'package:learning_studio_mobile/services/user_profile_service.dart';
import 'package:learning_studio_mobile/shared/widgets/clay_button.dart';

import '../features/forum/support/forum_test_support.dart';

const _settle = Duration(milliseconds: 400);

Future<void> settle(WidgetTester tester) async {
  await tester.pump();
  await tester.pump(_settle);
}

Future<void> press(WidgetTester tester, Finder button) async {
  await tester.ensureVisible(button);
  await tester.tap(button);
  await settle(tester);
}

Future<void> fillSignIn(WidgetTester tester) async {
  Future<void> type(String label, String text) =>
      tester.enterText(find.widgetWithText(TextFormField, label), text);
  await type('Email', 'ada@example.com');
  await type('Password', 'secret1');
  await press(tester, find.widgetWithText(FilledButton, 'Sign in'));
  await settle(tester);
}

Future<void> fillRegister(WidgetTester tester) async {
  Future<void> type(String label, String text) =>
      tester.enterText(find.widgetWithText(TextFormField, label), text);
  await type('Username', 'ada');
  await type('Email', 'ada@example.com');
  await type('Password', 'secret1secret1');
  await type('Confirm password', 'secret1secret1');
  await press(tester, find.byType(Checkbox));
  await press(tester, find.widgetWithText(FilledButton, 'Create account'));
  await settle(tester);
}

/// Signing in must actually LEAVE the sign-in screen.
///
/// Reported against TestFlight build 7: "it logged me in, but I had to tap the
/// back arrow to find out I was logged in. The UI did not move after logging in
/// with google so I was unsure."
///
/// Two plausible-looking mechanisms do NOT work here, which is why these drive
/// the real router instead of asserting on a widget tree:
///
///  * the redirect never sees `/login`. It matches on `state.uri.path`, and a
///    PUSHED auth screen leaves the location at the page underneath.
///  * `context.pop()` reports `canPop() == true` and then changes nothing,
///    because the auth flip's refresh re-parses first.
void main() {
  Future<(GoRouter, FakeAuthService)> pumpTo(
    WidgetTester tester,
    String route, {
    bool viaPushFromProfile = true,
    FakeAuthService? auth,
    FakeForumApi? forum,
  }) async {
    final fake = auth ?? FakeAuthService(loggedIn: false);
    final container = ProviderContainer(
      overrides: [
        authServiceProvider.overrideWith(() => fake),
        forumApiProvider.overrideWithValue(
          forum ?? (FakeForumApi()..topicDetail = topicDetail()),
        ),
        forumSyncStoreProvider.overrideWithValue(InMemoryForumSyncStore()),
        userProfileServiceProvider.overrideWith(
          () => FakeUserProfileService(username: 'tester'),
        ),
      ],
    );
    addTearDown(container.dispose);
    container.listen(appRouterProvider, (_, _) {});
    final router = container.read(appRouterProvider);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp.router(routerConfig: router),
      ),
    );

    if (viaPushFromProfile) {
      // The real path a user takes, not a synthetic deep link.
      router.go(AppRoutes.practice);
      await settle(tester);
      await tester.tap(find.byTooltip('Profile'));
      await settle(tester);
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await settle(tester);
      if (route == AppRoutes.register) {
        await tester.tap(find.textContaining("Don't have an account"));
        await settle(tester);
      }
    } else {
      router.go(route);
      await settle(tester);
    }
    return (router, fake);
  }

  testWidgets('signing in leaves the sign-in screen', (tester) async {
    final (router, _) = await pumpTo(tester, AppRoutes.login);
    expect(find.byType(LoginScreen), findsOneWidget);
    // The push is what breaks the redirect; assert the shape the bug needs.
    expect(
      router.routerDelegate.currentConfiguration.uri.path,
      AppRoutes.practice,
    );

    await fillSignIn(tester);

    expect(
      find.byType(LoginScreen),
      findsNothing,
      reason: 'signed in, but still looking at the sign-in form',
    );
    // Back where they started, now signed in — not dumped somewhere else.
    expect(find.byType(ProfileScreen), findsOneWidget);

    await tester.pump(const Duration(seconds: 4));
  });

  testWidgets('signing up leaves the register screen too', (tester) async {
    await pumpTo(tester, AppRoutes.register);
    expect(find.byType(RegisterScreen), findsOneWidget);

    await fillRegister(tester);

    expect(find.byType(RegisterScreen), findsNothing);
    expect(find.byType(ProfileScreen), findsOneWidget);

    await tester.pump(const Duration(seconds: 4));
  });

  testWidgets('arriving by redirect (not push) lands on Practice', (
    tester,
  ) async {
    // Here the location really IS /login, so there is nothing to return to.
    final (router, _) = await pumpTo(
      tester,
      AppRoutes.login,
      viaPushFromProfile: false,
    );
    expect(router.routerDelegate.currentConfiguration.uri.path, '/login');

    await fillSignIn(tester);
    // TWO transitions chain here, unlike the pushed cases: the redirect moves
    // /login -> /practice, and the dismissal runs too. One `settle` lands mid-flight
    // and reports "LoginScreen still present", which reads as a broken fix when
    // the truth is "not yet" -- the same false negative `_settle` guards against
    // in navigation_shell_test.dart.
    await settle(tester);
    await tester.pump(const Duration(seconds: 1));

    expect(find.byType(LoginScreen), findsNothing);
    expect(
      router.routerDelegate.currentConfiguration.uri.path,
      AppRoutes.practice,
    );
    expect(find.byType(PracticeScreen), findsOneWidget);

    await tester.pump(const Duration(seconds: 4));
  });

  group('signing in returns to where you were', () {
    const thread = '/forum/topics/7?postId=3';

    Future<void> back(WidgetTester tester) async {
      await tester.tap(find.byType(BackButton));
      await settle(tester);
    }

    /// The thread, opened from the forum the way the app opens one.
    Future<(GoRouter, FakeAuthService)> openThread(
      WidgetTester tester, {
      FakeAuthService? auth,
    }) async {
      final opened = await pumpTo(
        tester,
        AppRoutes.forum,
        viaPushFromProfile: false,
        auth: auth,
      );
      unawaited(opened.$1.push(thread));
      await settle(tester);
      return opened;
    }

    Future<void> openSignIn(WidgetTester tester, {Finder? button}) async {
      await press(tester, button ?? find.text('Sign in to reply'));
      expect(find.byType(LoginScreen), findsOneWidget);
    }

    void expectTheThreadAndItsPost(WidgetTester tester) {
      expect(find.byType(LoginScreen), findsNothing);
      expect(find.byType(RegisterScreen), findsNothing);
      final shown = tester.widget<ForumThreadScreen>(
        find.byType(ForumThreadScreen),
      );
      expect(shown.topicId, 7);
      expect(shown.highlightPostId, 3);
    }

    Future<void> expectBackLeadsToTheForum(WidgetTester tester) async {
      await back(tester);
      expect(find.byType(ForumScreen), findsOneWidget);
      expect(find.byType(ForumThreadScreen), findsNothing);
      expect(find.byType(LoginScreen), findsNothing);
      expect(find.byType(RegisterScreen), findsNothing);
      expect(find.byType(BackButton), findsNothing);
      await tester.pump(const Duration(seconds: 4));
    }

    group('from a thread, to it and its post', () {
      testWidgets('with login', (tester) async {
        await openThread(tester);
        await openSignIn(tester);
        await fillSignIn(tester);

        expectTheThreadAndItsPost(tester);
        await expectBackLeadsToTheForum(tester);
      });

      testWidgets('with register instead of login', (tester) async {
        await openThread(tester);
        await openSignIn(tester);
        await press(tester, find.textContaining("Don't have an account"));
        expect(find.byType(RegisterScreen), findsOneWidget);
        await fillRegister(tester);

        expectTheThreadAndItsPost(tester);
        await expectBackLeadsToTheForum(tester);
      });

      testWidgets('with register, then back to login', (tester) async {
        await openThread(tester);
        await openSignIn(tester);
        await press(tester, find.textContaining("Don't have an account"));
        await press(tester, find.textContaining('Already have an account'));
        expect(find.byType(LoginScreen), findsOneWidget);
        await fillSignIn(tester);

        expectTheThreadAndItsPost(tester);
        await expectBackLeadsToTheForum(tester);
      });
    });

    testWidgets('leaving sign-in goes back to the thread', (tester) async {
      await openThread(tester);
      await openSignIn(tester);
      await back(tester);

      expectTheThreadAndItsPost(tester);
      await expectBackLeadsToTheForum(tester);
    });

    testWidgets('from a locked forum, to its unlock', (tester) async {
      final (router, _) = await pumpTo(
        tester,
        AppRoutes.forum,
        viaPushFromProfile: false,
      );
      unawaited(router.push('/forum/boards/private-beta/unlock'));
      await settle(tester);
      await openSignIn(
        tester,
        button: find.widgetWithText(ClayButton, 'Sign in'),
      );
      await fillSignIn(tester);

      expect(find.byType(LoginScreen), findsNothing);
      final unlock = tester.widget<ForumUnlockScreen>(
        find.byType(ForumUnlockScreen),
      );
      expect(unlock.boardSlug, 'private-beta');
      expect(find.widgetWithText(TextField, 'Password'), findsOneWidget);
      await back(tester);
      expect(find.byType(ForumScreen), findsOneWidget);
      await tester.pump(const Duration(seconds: 4));
    });

    testWidgets('a members-only page is not a return address', (tester) async {
      final (router, _) = await pumpTo(
        tester,
        AppRoutes.forum,
        viaPushFromProfile: false,
      );
      unawaited(
        router.push(
          signInLocation(AppRoutes.login, from: AppRoutes.forumMessages),
        ),
      );
      await settle(tester);
      await fillSignIn(tester);

      expect(find.byType(LoginScreen), findsNothing);
      expect(find.byType(ForumScreen), findsOneWidget);
      expect(router.canPop(), isFalse);
      await tester.pump(const Duration(seconds: 4));
    });

    group('an address that is not a page is ignored', () {
      for (final from in [
        'https://x.test',
        '//x.test',
        '/login',
        '/no-such-page',
        '/forum/a/b/c',
      ]) {
        testWidgets(from, (tester) async {
          final (router, _) = await pumpTo(
            tester,
            AppRoutes.forum,
            viaPushFromProfile: false,
          );
          unawaited(router.push(signInLocation(AppRoutes.login, from: from)));
          await settle(tester);
          await fillSignIn(tester);

          expect(find.byType(ForumScreen), findsOneWidget);
          expect(find.byType(LoginScreen), findsNothing);
          final matches = router.routerDelegate.currentConfiguration;
          expect(matches.last.matchedLocation, AppRoutes.forum);
          expect(router.canPop(), isFalse);
          await tester.pump(const Duration(seconds: 4));
        });
      }
    });

    test('safeReturnAddress keeps pages of the app', () {
      for (final from in [
        '/forum',
        '/forum/topics/7?postId=3',
        '/forum/x?q=a%20b',
        '/login-help',
      ]) {
        expect(safeReturnAddress(from), from, reason: from);
      }
    });

    test('safeReturnAddress refuses everything else', () {
      for (final from in [
        null,
        '',
        'events',
        'https://x.test',
        'javascript:alert(1)',
        '//x.test',
        '/%2Fx.test',
        r'/\x.test',
        '/%5Cx.test',
        '/forum\n',
        '/forum%0A',
        '/forum%00',
        '/forum%C2%85',
        '/forum%ZZ',
        '/forum%FF',
        '/login',
        '/login/',
        '/login?from=%2Fevents',
        '/login#top',
        '/%6Cogin',
        '/forum/../login',
        '/forum/%2E%2E/login',
        '/register',
        '/register?x=1',
        '/forum/..//login',
        '/forum/..//x.test',
        '/forum/messages',
        '/forum/messages/ada?x=1',
        '/forum/../forum/messages',
        '/forum/groups/new',
      ]) {
        expect(safeReturnAddress(from), isNull, reason: '$from');
      }
    });
  });
}
