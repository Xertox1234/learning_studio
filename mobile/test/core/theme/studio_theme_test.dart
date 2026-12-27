import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/core/theme/studio_palette.dart';
import 'package:learning_studio_mobile/core/theme/studio_theme.dart';

void main() {
  StudioTheme build(
    AppDensity density, {
    Brightness brightness = Brightness.dark,
  }) => StudioTheme.fromColors(
    colors: StudioPalette.of(brightness),
    density: density,
  );

  final ext = build(AppDensity.cozy);

  group('StudioTheme.fromColors', () {
    test('accents come from the Studio palette', () {
      expect(ext.clay, StudioPalette.dark.clay);
      expect(ext.berry, StudioPalette.dark.berry);
      expect(ext.sky, StudioPalette.dark.sky);
      expect(ext.ink2, StudioPalette.dark.ink2);
      expect(ext.line, StudioPalette.dark.line);
    });

    test('cozy padding is 16/16/12', () {
      expect(ext.padCard, 16.0);
      expect(ext.padScreen, 16.0);
      expect(ext.gapY, 12.0);
    });

    test('comfortable is 18/18/14 and compact is 12/14/10', () {
      final comfortable = build(AppDensity.comfortable);
      expect(
        [comfortable.padCard, comfortable.padScreen, comfortable.gapY],
        [18.0, 18.0, 14.0],
      );
      final compact = build(AppDensity.compact);
      expect(
        [compact.padCard, compact.padScreen, compact.gapY],
        [12.0, 14.0, 10.0],
      );
    });
  });

  group('shadows', () {
    test('dark shadows are stronger than light ones', () {
      // Regression: Flutter previously used the web's LIGHT-mode alphas in both
      // modes, so elevation was invisible against the near-black dark ground.
      final darkShadow = build(AppDensity.cozy).shadow2;
      final lightShadow = build(
        AppDensity.cozy,
        brightness: Brightness.light,
      ).shadow2;
      expect(
        darkShadow.last.color.a,
        greaterThan(lightShadow.last.color.a),
        reason: 'a shadow must work against the dark ground',
      );
    });

    test('each level is softer and wider than the one below', () {
      expect(
        ext.shadow2.last.blurRadius,
        greaterThan(ext.shadow1.last.blurRadius),
      );
      expect(
        ext.shadow3.last.blurRadius,
        greaterThan(ext.shadow2.last.blurRadius),
      );
    });
  });

  group('materials', () {
    test('cards are a flat fill with a border and a radius', () {
      final decoration = ext.cardDecoration();
      expect(decoration.color, StudioPalette.dark.surface);
      expect(decoration.gradient, isNull);
      expect(decoration.border, isNotNull);
      expect(decoration.borderRadius, isNotNull);
    });

    test('every tile tone has its own fill', () {
      expect({
        for (final t in StudioTileTone.values) ext.tile(t),
      }, hasLength(4));
    });
  });

  group('fallback', () {
    test('is dark Studio at cozy — the app defaults', () {
      // A stand-in palette here would hide colour bugs in every widget test
      // that pumps a bare ThemeData.
      expect(StudioTheme.fallback.clay, StudioPalette.dark.clay);
      expect(StudioTheme.fallback.padCard, 16.0);
    });
  });

  group('copyWith', () {
    test('overrides only the named fields', () {
      final copy = ext.copyWith(padCard: 18.0);
      expect(copy.padCard, 18.0);
      expect(copy.clay, ext.clay);
      expect(copy.gapY, ext.gapY);
    });
  });

  group('lerp', () {
    test('interpolates between the two modes without throwing', () {
      final lightExt = build(AppDensity.cozy, brightness: Brightness.light);
      final mid = ext.lerp(lightExt, 0.5);
      expect(mid.padCard, 16.0);
      expect(mid.tiles, hasLength(StudioTileTone.values.length));
    });
  });
}
