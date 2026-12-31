import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/config/density_notifier.dart';
import 'package:learning_studio_mobile/core/theme/app_theme.dart';
import 'package:learning_studio_mobile/core/theme/studio_theme.dart';
import 'package:learning_studio_mobile/features/settings/settings_screen.dart';
import 'package:learning_studio_mobile/services/auth_service.dart';

import '../forum/support/forum_test_support.dart';

/// Fake density notifier that updates state WITHOUT writing to
/// FlutterSecureStorage — a real write throws MissingPluginException in a
/// widget test (there is no platform channel).
class _FakeDensityNotifier extends DensityNotifier {
  @override
  AppDensity build() => AppDensity.cozy;

  @override
  void setDensity(AppDensity density) => state = density;
}

Widget _wrap(Widget child) => ProviderScope(
  overrides: [
    densityProvider.overrideWith(_FakeDensityNotifier.new),
    authServiceProvider.overrideWith(() => FakeAuthService(loggedIn: false)),
  ],
  child: MaterialApp(
    theme: AppTheme.build(Brightness.light, AppDensity.cozy),
    home: child,
  ),
);

void main() {
  testWidgets('offers the three themes, and the phone\'s own', (tester) async {
    await tester.pumpWidget(_wrap(const SettingsScreen()));
    for (final name in ['Same as phone', 'Light', 'Dark', 'Ultra Dark']) {
      expect(find.text(name), findsOneWidget, reason: name);
    }
  });

  testWidgets('shows the canonical product name', (tester) async {
    await tester.pumpWidget(_wrap(const SettingsScreen()));
    await tester.scrollUntilVisible(find.text('Learning Studio'), 200);
    expect(find.text('Learning Studio'), findsOneWidget);
  });

  testWidgets('density SegmentedButton renders 3 segments', (tester) async {
    await tester.pumpWidget(_wrap(const SettingsScreen()));
    expect(find.text('Comfortable'), findsOneWidget);
    expect(find.text('Cozy'), findsOneWidget);
    expect(find.text('Compact'), findsOneWidget);
  });

  testWidgets('sound effects can be turned off', (tester) async {
    FlutterSecureStorage.setMockInitialValues({});
    await tester.pumpWidget(_wrap(const SettingsScreen()));
    final tile = find.widgetWithText(SwitchListTile, 'Sound effects');
    await tester.scrollUntilVisible(tile, 200);
    await tester.ensureVisible(tile);
    await tester.pumpAndSettle();
    expect(find.text('PRACTICE'), findsOneWidget);
    expect(tester.widget<SwitchListTile>(tile).value, isTrue);
    await tester.tap(tile);
    await tester.pumpAndSettle();
    expect(tester.widget<SwitchListTile>(tile).value, isFalse);
    expect(
      await const FlutterSecureStorage().read(key: 'practice_sounds'),
      'off',
    );
  });
}
