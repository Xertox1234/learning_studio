import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/core/theme/app_theme.dart';
import 'package:learning_studio_mobile/core/theme/studio_theme.dart';
import 'package:learning_studio_mobile/features/forum/widgets/author_identity.dart';
import 'package:learning_studio_mobile/features/practice/practice_screen.dart';
import 'package:learning_studio_mobile/services/auth_service.dart';
import 'package:learning_studio_mobile/services/user_profile_service.dart';

import '../../support/phones.dart';
import '../forum/support/forum_test_support.dart';

Future<void> _pump(WidgetTester tester, {required bool loggedIn}) async {
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        authServiceProvider.overrideWith(
          () => FakeAuthService(loggedIn: loggedIn),
        ),
        userProfileServiceProvider.overrideWith(
          () => FakeUserProfileService(username: 'tester'),
        ),
      ],
      child: MaterialApp(
        theme: AppTheme.build(Brightness.dark, AppDensity.cozy),
        home: const PracticeScreen(),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(loadAppFonts);

  testWidgets('says that practice is not there yet', (tester) async {
    await _pump(tester, loggedIn: false);
    expect(find.text('Quick practice is on its way'), findsOneWidget);
  });

  testWidgets('the profile button shows the member once signed in', (
    tester,
  ) async {
    await _pump(tester, loggedIn: false);
    expect(find.byTooltip('Profile'), findsOneWidget);
    expect(find.byType(AuthorAvatar), findsNothing);
    await tester.pumpWidget(const SizedBox());

    await _pump(tester, loggedIn: true);
    expect(find.byTooltip('Profile'), findsOneWidget);
    expect(find.byType(AuthorAvatar), findsOneWidget);
  });

  for (final phone in testPhones) {
    testWidgets('fits and is accessible: ${phoneName(phone)}', (tester) async {
      usePhone(tester, phone);
      await _pump(tester, loggedIn: true);
      expect(tester.takeException(), isNull);
      await expectAccessible(tester);
    });
  }
}
