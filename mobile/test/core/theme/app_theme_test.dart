import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/core/constants/app_spacing.dart';
import 'package:learning_studio_mobile/core/theme/app_theme.dart';
import 'package:learning_studio_mobile/core/theme/studio_palette.dart';
import 'package:learning_studio_mobile/core/theme/studio_theme.dart';

void main() {
  final light = AppTheme.build(Brightness.light, AppDensity.cozy);
  final dark = AppTheme.build(Brightness.dark, AppDensity.cozy);

  group('Material 3 NavigationBar theme (todo 384)', () {
    // MainShell renders a NavigationBar. The `bottomNavigationBarTheme` that
    // used to sit alongside it styles BottomNavigationBar — a DIFFERENT,
    // Material 2 widget — and todo 384 read its presence as proof the nav bar
    // was themed. It was not: without `navigationBarTheme` the shell renders
    // in stock M3 purple.
    test('navigationBarTheme is defined, not just the legacy M2 one', () {
      expect(
        dark.navigationBarTheme.backgroundColor,
        StudioPalette.dark.surface,
        reason: 'the shell nav bar must use the Studio surface, not M3 default',
      );
    });

    test('selected and unselected destinations are distinguishable', () {
      final icons = dark.navigationBarTheme.iconTheme;
      expect(icons, isNotNull);

      final selected = icons!.resolve({WidgetState.selected})?.color;
      final unselected = icons.resolve(<WidgetState>{})?.color;

      expect(selected, StudioPalette.dark.ink);
      expect(unselected, StudioPalette.dark.ink3);
      // Lucide has no filled variants, so colour is the ONLY thing marking the
      // active tab. If these ever resolve the same, the user cannot tell which
      // tab they are on.
      expect(selected, isNot(unselected));
    });
  });

  group('AppTheme.build', () {
    test('primary is the Studio CTA colour in each mode', () {
      expect(light.colorScheme.primary, StudioPalette.light.primary);
      expect(dark.colorScheme.primary, StudioPalette.dark.primary);
      // Light derives from the same ramp rather than inverting, so the two
      // modes must NOT share a primary.
      expect(light.colorScheme.primary, isNot(dark.colorScheme.primary));
    });

    test('the four Studio ground levels map onto ColorScheme', () {
      // Studio has ground → surface → surface-2 → surface-3 where Material has
      // `surface` plus containers. Getting this mapping wrong flattens the
      // whole design, so it is pinned explicitly.
      expect(dark.scaffoldBackgroundColor, StudioPalette.dark.ground);
      expect(dark.colorScheme.surface, StudioPalette.dark.surface);
      expect(dark.colorScheme.surfaceContainerLow, StudioPalette.dark.surface2);
      expect(
        dark.colorScheme.surfaceContainerHigh,
        StudioPalette.dark.surface3,
      );
    });

    test('StudioTheme is attached', () {
      expect(light.extension<StudioTheme>(), isNotNull);
    });

    test('density drives the extension padding', () {
      final compact = AppTheme.build(Brightness.light, AppDensity.compact);
      expect(compact.extension<StudioTheme>()!.padCard, 12.0);
      expect(light.extension<StudioTheme>()!.padCard, 16.0);
    });

    test('useMaterial3 is true', () {
      expect(light.useMaterial3, isTrue);
    });
  });

  group('controls are explicitly themed, not left at M3 defaults', () {
    // Objective 5: an unthemed control silently leaves the design system. Each
    // of these asserts a Studio token reached the widget's theme.
    test('inputs use the canonical radius and border colours', () {
      final input = dark.inputDecorationTheme;
      final border = input.enabledBorder! as OutlineInputBorder;
      expect(border.borderRadius.topLeft.x, AppSpacing.rSm);
      expect(border.borderSide.color, StudioPalette.dark.line2);
      expect(
        (input.focusedBorder! as OutlineInputBorder).borderSide.color,
        StudioPalette.dark.primary,
      );
      expect(
        (input.errorBorder! as OutlineInputBorder).borderSide.color,
        StudioPalette.dark.error,
      );
    });

    test('an enabled field is unfilled and a disabled one is not', () {
      // Mirrors the web: transparent over the card until `disabled:bg-surface-2`.
      final fill = dark.inputDecorationTheme.fillColor!;
      expect(
        WidgetStateProperty.resolveAs<Color>(fill, <WidgetState>{}),
        Colors.transparent,
      );
      expect(
        WidgetStateProperty.resolveAs<Color>(fill, {WidgetState.disabled}),
        StudioPalette.dark.surface2,
      );
    });

    test('dialogs, sheets, snackbars and chips carry Studio surfaces', () {
      expect(dark.dialogTheme.backgroundColor, StudioPalette.dark.surface2);
      expect(
        dark.bottomSheetTheme.backgroundColor,
        StudioPalette.dark.surface2,
      );
      expect(dark.snackBarTheme.backgroundColor, StudioPalette.dark.surface3);
      expect(dark.chipTheme.backgroundColor, StudioPalette.dark.surface2);
      expect(dark.badgeTheme.backgroundColor, StudioPalette.dark.error);
      expect(dark.popupMenuTheme.color, StudioPalette.dark.surface2);
      expect(dark.tooltipTheme.textStyle!.color, StudioPalette.dark.ink);
    });

    test('every button variant is themed and pill-shaped', () {
      for (final (name, shape) in [
        ('filled', dark.filledButtonTheme.style?.shape),
        ('elevated', dark.elevatedButtonTheme.style?.shape),
        ('outlined', dark.outlinedButtonTheme.style?.shape),
        ('text', dark.textButtonTheme.style?.shape),
      ]) {
        final resolved =
            shape?.resolve(<WidgetState>{}) as RoundedRectangleBorder?;
        expect(resolved, isNotNull, reason: '$name button is unthemed');
        expect(
          (resolved!.borderRadius as BorderRadius).topLeft.x,
          AppSpacing.rPill,
          reason: '$name button must be a pill',
        );
      }
    });

    test('no control is left on the stock M3 purple', () {
      // The baseline M3 seed colour. If any of these ever equals it, that
      // control never got a Studio value.
      const m3Purple = Color(0xFF6750A4);
      for (final color in <Color?>[
        dark.colorScheme.primary,
        dark.navigationBarTheme.backgroundColor,
        dark.chipTheme.backgroundColor,
        dark.dialogTheme.backgroundColor,
        dark.floatingActionButtonTheme.backgroundColor,
      ]) {
        expect(color, isNot(m3Purple));
      }
    });
  });
}
