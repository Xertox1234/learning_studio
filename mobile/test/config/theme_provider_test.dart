import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/config/theme_provider.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  ProviderContainer start(Map<String, String> stored) {
    FlutterSecureStorage.setMockInitialValues(stored);
    final container = ProviderContainer();
    addTearDown(container.dispose);
    container.listen(themeChoiceProvider, (_, _) {});
    return container;
  }

  test('follows the phone until the person picks', () async {
    final container = start({});
    await pumpEventQueue();
    expect(container.read(themeChoiceProvider), AppThemeChoice.system);
    expect(AppThemeChoice.system.themeMode, ThemeMode.system);
  });

  test('a picked theme is kept for the next launch', () async {
    final first = start({});
    first.read(themeChoiceProvider.notifier).choose(AppThemeChoice.ultraDark);
    await pumpEventQueue();
    expect(
      await const FlutterSecureStorage().read(key: ThemeChoice.storageKey),
      'ultraDark',
    );

    final next = start({ThemeChoice.storageKey: 'ultraDark'});
    await pumpEventQueue();
    expect(next.read(themeChoiceProvider), AppThemeChoice.ultraDark);
    expect(AppThemeChoice.ultraDark.themeMode, ThemeMode.dark);
  });

  test('a saved choice read late does not undo a new one', () async {
    final container = start({ThemeChoice.storageKey: 'light'});
    container.read(themeChoiceProvider.notifier).choose(AppThemeChoice.dark);
    await pumpEventQueue();
    expect(container.read(themeChoiceProvider), AppThemeChoice.dark);
  });

  test('an unknown saved value is ignored', () async {
    final container = start({ThemeChoice.storageKey: 'sepia'});
    await pumpEventQueue();
    expect(container.read(themeChoiceProvider), AppThemeChoice.system);
  });
}
