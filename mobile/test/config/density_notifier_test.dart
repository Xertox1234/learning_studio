import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/config/density_notifier.dart';
import 'package:learning_studio_mobile/core/theme/app_theme.dart';
import 'package:learning_studio_mobile/core/theme/studio_theme.dart';

void main() {
  group('DensityNotifier', () {
    test('starts at the canonical default', () {
      final container = ProviderContainer();
      addTearDown(container.dispose);
      expect(container.read(densityProvider), AppTheme.defaultDensity);
      // Spelled out as well as read from the constant: if someone changes
      // `defaultDensity`, the parity test against the canonical contract is
      // what should fail, and this literal says what the value is today.
      expect(container.read(densityProvider), AppDensity.cozy);
    });

    test('setDensity updates the state', () {
      final container = ProviderContainer();
      addTearDown(container.dispose);
      container.read(densityProvider.notifier).setDensity(AppDensity.compact);
      expect(container.read(densityProvider), AppDensity.compact);
    });
  });
}
