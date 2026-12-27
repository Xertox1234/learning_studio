import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/core/theme/app_theme.dart';
import 'package:learning_studio_mobile/core/theme/studio_theme.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_api.dart';
import 'package:learning_studio_mobile/features/profile/forum_notification_settings_card.dart';
import 'package:learning_studio_mobile/features/profile/profile_screen.dart';
import 'package:learning_studio_mobile/services/push_registration_service.dart';
import 'package:learning_studio_mobile/models/user_profile.dart';
import 'package:learning_studio_mobile/services/auth_service.dart';
import 'package:learning_studio_mobile/services/user_profile_service.dart';

import '../forum/support/forum_test_support.dart';

final _mockDate = DateTime(2024, 1, 15);

UserProfile _mockProfile() => UserProfile(
  id: 1,
  username: 'testuser',
  email: 'test@example.com',
  firstName: 'Test',
  lastName: 'User',
  dateJoined: _mockDate,
);

/// Fake notifier that resolves to a fixed profile without hitting the backend,
/// so the screen renders its `data` branch (the `SingleChildScrollView`).
class _FakeUserProfileService extends UserProfileService {
  @override
  Future<UserProfile?> build() async => _mockProfile();
}

/// The real service reads the phone's secure storage.
class _FakeAuthService extends AuthService {
  _FakeAuthService({required this.loggedIn});
  final bool loggedIn;

  @override
  AuthState build() =>
      loggedIn ? const AuthState(jwtToken: 'test-jwt') : const AuthState();
}

Widget _wrap(
  AppDensity density, {
  bool loggedIn = true,
  bool pushAvailable = false,
}) => ProviderScope(
  overrides: [
    pushAvailableProvider.overrideWithValue(pushAvailable),
    authServiceProvider.overrideWith(
      () => _FakeAuthService(loggedIn: loggedIn),
    ),
    userProfileServiceProvider.overrideWith(_FakeUserProfileService.new),
    // The settings card reads forum/me/profile/ (todo 620): never the network.
    forumApiProvider.overrideWithValue(FakeForumApi()),
  ],
  child: MaterialApp(
    theme: AppTheme.build(Brightness.light, density),
    home: const ProfileScreen(),
  ),
);

void main() {
  testWidgets('scroll padding uses ext.padScreen (compact = 14)', (
    tester,
  ) async {
    // compact.padScreen == 14, which differs from BOTH the old hardcoded 16
    // AND the fallback's 18 — so this proves the real extension is wired and
    // the padding is density-responsive (not silently falling back).
    await tester.pumpWidget(_wrap(AppDensity.compact));
    await tester.pumpAndSettle();

    final scrollView = tester.widget<SingleChildScrollView>(
      find.byType(SingleChildScrollView),
    );
    final padding = scrollView.padding as EdgeInsets?;
    expect(padding?.left, equals(14.0));
  });

  testWidgets('renders profile data without crashing', (tester) async {
    await tester.pumpWidget(_wrap(AppDensity.cozy));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.text('Test User'), findsOneWidget);
  });

  testWidgets('signed out it offers sign-in instead of a failed fetch', (
    tester,
  ) async {
    await tester.pumpWidget(_wrap(AppDensity.cozy, loggedIn: false));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);

    // The regression this guards: signed out, the screen used to watch
    // userProfileServiceProvider, take a 401, and render "Failed to load
    // profile" over the raw exception plus a Retry that could never succeed --
    // on the one tab that is meant to offer sign-in (todo 384).
    expect(find.text('Failed to load profile'), findsNothing);
    expect(find.widgetWithText(ElevatedButton, 'Retry'), findsNothing);

    expect(find.widgetWithText(FilledButton, 'Sign in'), findsOneWidget);
    expect(
      find.widgetWithText(OutlinedButton, 'Create an account'),
      findsOneWidget,
    );
  });

  testWidgets('shows the account, and nothing the website has no address for', (
    tester,
  ) async {
    await tester.pumpWidget(_wrap(AppDensity.cozy));
    await tester.pumpAndSettle();

    expect(find.text('@testuser'), findsOneWidget);
    expect(find.text('test@example.com'), findsOneWidget);
    expect(find.text('Jan 2024'), findsOneWidget);
    expect(find.byTooltip('Edit profile'), findsNothing);
    expect(find.text('My forum photos'), findsOneWidget);
  });

  testWidgets('offers the push and email choices only where push works', (
    tester,
  ) async {
    await tester.pumpWidget(_wrap(AppDensity.cozy));
    await tester.pumpAndSettle();
    expect(find.byType(ForumNotificationSettingsCard), findsNothing);

    await tester.pumpWidget(const SizedBox());
    await tester.pumpWidget(_wrap(AppDensity.cozy, pushAvailable: true));
    await tester.pumpAndSettle();
    expect(find.byType(ForumNotificationSettingsCard), findsOneWidget);
  });
}
