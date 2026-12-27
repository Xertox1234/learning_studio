import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/auth/login_screen.dart';
import 'package:learning_studio_mobile/features/auth/password_reset_link.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_link_launcher.dart';
import 'package:learning_studio_mobile/services/auth_service.dart';

import '../forum/support/forum_test_support.dart';

final _resetPage = Uri.parse(
  'https://learn.example.com/accounts/password/reset/',
);

void main() {
  Future<FakeAuthService> pumpLogin(
    WidgetTester tester, {
    ForumLinkLauncher? launcher,
  }) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final auth = FakeAuthService(loggedIn: false);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authServiceProvider.overrideWith(() => auth),
          passwordResetUriProvider.overrideWithValue(_resetPage),
          if (launcher != null)
            forumLinkLauncherProvider.overrideWithValue(launcher),
        ],
        child: const MaterialApp(home: LoginScreen()),
      ),
    );
    return auth;
  }

  Finder field(String label) => find.widgetWithText(TextFormField, label);

  testWidgets('"Forgot password?" opens the website\'s reset page', (
    tester,
  ) async {
    final opened = <Uri>[];
    await pumpLogin(
      tester,
      launcher: (uri) async {
        opened.add(uri);
        return true;
      },
    );

    await tester.tap(find.text('Forgot password?'));
    await tester.pumpAndSettle();

    expect(opened, [_resetPage]);
    expect(find.byType(SnackBar), findsNothing);
  });

  testWidgets('it says so when the reset page does not open', (tester) async {
    await pumpLogin(tester, launcher: (_) => throw StateError('no browser'));

    await tester.tap(find.text('Forgot password?'));
    await tester.pumpAndSettle();

    expect(find.text('Could not open the reset page.'), findsOneWidget);
  });

  testWidgets('a refused sign-in keeps the form and says why', (tester) async {
    final auth = await pumpLogin(tester);
    auth.signInError = AuthException(signInRefusedMessage);
    await tester.enterText(field('Email'), 'ada@example.com');
    await tester.enterText(field('Password'), 'wrong');

    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();

    expect(auth.signIns, ['ada@example.com']);
    expect(find.text(signInRefusedMessage), findsOneWidget);
    expect(find.text('ada@example.com'), findsOneWidget);
  });

  testWidgets('an empty form sends nothing', (tester) async {
    final auth = await pumpLogin(tester);

    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();

    expect(find.text('Enter your email'), findsOneWidget);
    expect(find.text('Enter your password'), findsOneWidget);
    expect(auth.signIns, isEmpty);
  });

  test('a new password needs the website\'s minimum of 8', () {
    expect(minPasswordLength, 8);
    expect(validatePassword(''), 'Enter a password');
    expect(validatePassword('a' * 7), 'Use at least 8 characters');
    expect(validatePassword('a' * 8), isNull);
  });
}
