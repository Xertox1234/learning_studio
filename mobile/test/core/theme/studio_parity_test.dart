import 'dart:io';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/core/theme/studio_palette.dart';

/// The app's three palettes against the website's tokens.
///
/// Reads `frontend/src/styles/tokens.css` itself, so changing a colour on the
/// website fails here until `studio_palette.dart` follows.
void main() {
  final css = File('../frontend/src/styles/tokens.css').readAsStringSync();

  for (final (theme, colors) in [
    ('frost', StudioPalette.light),
    ('midnight', StudioPalette.dark),
    ('graphite', StudioPalette.ultraDark),
  ]) {
    test('$theme matches the website', () {
      final t = _tokensOf(css, theme);
      Color token(String name) => _parse(t[name]!);
      final raised = token('panel-raised');
      Color tile(String name) => _mixOklab(token(name), raised, 0.22);

      final expected = {
        'ground': (colors.ground, token('canvas')),
        'surface': (colors.surface, token('panel')),
        'surface2': (
          colors.surface2,
          _mixOklab(raised, token('text-strong'), 0.95),
        ),
        'surface3': (
          colors.surface3,
          _mixOklab(raised, token('text-strong'), 0.90),
        ),
        'ink': (colors.ink, token('text-strong')),
        'ink2': (colors.ink2, token('text')),
        'ink3': (colors.ink3, token('muted')),
        'line': (colors.line, token('edge')),
        'line2': (colors.line2, token('edge-strong')),
        'primary': (colors.primary, token('accent')),
        'onPrimary': (colors.onPrimary, token('on-accent')),
        'go': (colors.go, token('go')),
        'onGo': (colors.onGo, token('on-go')),
        'secondary': (colors.secondary, token('muted')),
        'tertiary': (colors.tertiary, token('syntax-function')),
        'clay': (colors.clay, token('syntax-function')),
        'onClay': (colors.onClay, token('canvas')),
        'leaf': (colors.leaf, token('ok')),
        'berry': (colors.berry, token('syntax-function')),
        'sky': (colors.sky, token('syntax-number')),
        'ok': (colors.ok, token('ok')),
        'warn': (colors.warn, token('warn')),
        'error': (colors.error, token('warn')),
        'onError': (colors.onError, token('canvas')),
        'tileSage': (colors.tileSage, tile('ok')),
        'tilePollen': (colors.tilePollen, tile('accent')),
        'tileBloom': (colors.tileBloom, tile('syntax-function')),
        'tileOrchid': (colors.tileOrchid, tile('syntax-number')),
        'glow': (colors.glow, token('spot')),
        'shadow': (colors.shadow, token('shadow')),
      };
      expect(
        {for (final MapEntry(:key, :value) in expected.entries) key: value.$1},
        {for (final MapEntry(:key, :value) in expected.entries) key: value.$2},
      );
    });
  }

  // Text the app draws, against WCAG's 4.5:1 for body text.
  for (final (name, c) in [
    ('light', StudioPalette.light),
    ('dark', StudioPalette.dark),
    ('ultra dark', StudioPalette.ultraDark),
  ]) {
    test('$name text is readable on its background', () {
      for (final (label, text, background) in [
        ('ink on ground', c.ink, c.ground),
        ('ink2 on ground', c.ink2, c.ground),
        ('ink2 on surface2', c.ink2, c.surface2),
        ('ink3 on surface', c.ink3, c.surface),
        ('primary on ground', c.primary, c.ground),
        ('onPrimary on primary', c.onPrimary, c.primary),
        ('onGo on go', c.onGo, c.go),
        ('error on surface', c.error, c.surface),
        ('onError on error', c.onError, c.error),
        for (final (tone, tile) in [
          ('sage', c.tileSage),
          ('pollen', c.tilePollen),
          ('bloom', c.tileBloom),
          ('orchid', c.tileOrchid),
        ])
          ('ink on the $tone tile', c.ink, tile),
      ]) {
        expect(
          _contrast(text, background),
          greaterThanOrEqualTo(4.5),
          reason: label,
        );
      }
    });
  }
}

/// The `--t-*` values of [theme], by name without the prefix.
Map<String, String> _tokensOf(String css, String theme) {
  final start = css.indexOf('[data-theme="$theme"]');
  expect(start, isNonNegative, reason: 'no $theme theme in tokens.css');
  final block = css.substring(start, css.indexOf('\n}', start));
  return {
    for (final m in RegExp(r'--t-([\w-]+):\s*([^;]+);').allMatches(block))
      m[1]!: m[2]!.trim(),
  };
}

Color _parse(String value) {
  if (value.startsWith('#')) {
    return Color(0xFF000000 | int.parse(value.substring(1), radix: 16));
  }
  final [r, g, b, a] = [
    for (final m in RegExp(r'[\d.]+').allMatches(value)) double.parse(m[0]!),
  ];
  return Color.fromARGB((a * 255).round(), r.toInt(), g.toInt(), b.toInt());
}

double _contrast(Color a, Color b) {
  final (la, lb) = (a.computeLuminance(), b.computeLuminance());
  return (math.max(la, lb) + 0.05) / (math.min(la, lb) + 0.05);
}

/// CSS `color-mix(in oklab, a share, b)` for opaque colours.
Color _mixOklab(Color a, Color b, double share) {
  final (x, y) = (_toOklab(a), _toOklab(b));
  return _fromOklab([
    for (var i = 0; i < 3; i++) x[i] * share + y[i] * (1 - share),
  ]);
}

List<double> _toOklab(Color c) {
  double linear(double v) =>
      v <= 0.04045 ? v / 12.92 : math.pow((v + 0.055) / 1.055, 2.4).toDouble();
  double root(double v) => math.pow(v, 1 / 3).toDouble();
  final (r, g, b) = (linear(c.r), linear(c.g), linear(c.b));
  final l = root(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  final m = root(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  final s = root(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

Color _fromOklab(List<double> lab) {
  final [lightness, a, b] = lab;
  double cube(double v) => v * v * v;
  final l = cube(lightness + 0.3963377774 * a + 0.2158037573 * b);
  final m = cube(lightness - 0.1055613458 * a - 0.0638541728 * b);
  final s = cube(lightness - 0.0894841775 * a - 1.291485548 * b);
  int channel(double v) {
    final c = v.clamp(0.0, 1.0);
    final encoded = c <= 0.0031308
        ? 12.92 * c
        : 1.055 * math.pow(c, 1 / 2.4) - 0.055;
    return (encoded * 255).round();
  }

  return Color.fromARGB(
    255,
    channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    channel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  );
}
