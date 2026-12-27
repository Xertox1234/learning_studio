import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/core/constants/app_spacing.dart';

void main() {
  group('AppSpacing radius tokens', () {
    test('rXs is 7', () => expect(AppSpacing.rXs, 7.0));
    test('rSm is 10', () => expect(AppSpacing.rSm, 10.0));
    test('rMd is 16', () => expect(AppSpacing.rMd, 16.0));
    test('rLg is 20', () => expect(AppSpacing.rLg, 20.0));
    test('rXl is 28', () => expect(AppSpacing.rXl, 28.0));
    test('rPill is 999', () => expect(AppSpacing.rPill, 999.0));
  });
}
