import 'package:flutter/material.dart';

/// Learning Studio's colours, the same three themes as the website.
///
/// Every value is a `--t-*` role from `frontend/src/styles/tokens.css`, mapped
/// onto the forum's names exactly as `frontend/src/forum/forum.css` maps them
/// (`--gt-*`). The few roles that file mixes with `color-mix(in oklab, …)` are
/// resolved ahead of time here, because Flutter cannot blend in oklab.
///
/// Do not adjust a colour here. Change the website's token, then copy it:
/// `studio_parity_test.dart` reads both CSS sources' values and fails on drift.
class StudioColors {
  const StudioColors({
    required this.ground,
    required this.surface,
    required this.surface2,
    required this.surface3,
    required this.ink,
    required this.ink2,
    required this.ink3,
    required this.line,
    required this.line2,
    required this.primary,
    required this.onPrimary,
    required this.go,
    required this.onGo,
    required this.secondary,
    required this.tertiary,
    required this.clay,
    required this.onClay,
    required this.leaf,
    required this.berry,
    required this.sky,
    required this.ok,
    required this.warn,
    required this.error,
    required this.onError,
    required this.tileSage,
    required this.tilePollen,
    required this.tileBloom,
    required this.tileOrchid,
    required this.glow,
    required this.shadow,
  });

  /// The page behind everything (`--t-canvas`).
  final Color ground;

  /// Cards and bars (`--t-panel`), then two raised steps above it.
  final Color surface, surface2, surface3;

  /// Strong, normal and muted text.
  final Color ink, ink2, ink3;

  /// Hairline and emphasised borders. Most carry alpha: lay them over a
  /// surface, never use them as a fill.
  final Color line, line2;

  /// The accent (links, selection, progress) and the text on it.
  final Color primary, onPrimary;

  /// The main button of a screen (`--t-go`) and the text on it.
  final Color go, onGo;

  /// Quiet accent, also the focus colour.
  final Color secondary;

  /// Cyan markers (pinned, solved); [clay] is the same with its own text.
  final Color tertiary, clay, onClay;

  /// Green, cyan and yellow-green accents for small elements.
  final Color leaf, berry, sky;

  /// Status roles. [error] pairs with [onError].
  final Color ok, warn, error, onError;

  /// Fills of the accent tiles, one per [StudioTileTone].
  final Color tileSage, tilePollen, tileBloom, tileOrchid;

  /// The soft light at the top left of the page and of each card.
  final Color glow;

  /// Shadow colour, alpha included.
  final Color shadow;
}

/// The accent of an icon tile. The names are the ones the forum's server
/// sends for a board (`sage`, `pollen`, `bloom`, `orchid`), so they stay; the
/// colours are Learning Studio's.
enum StudioTileTone { sage, pollen, bloom, orchid }

abstract final class StudioPalette {
  /// Light on the website ("frost").
  static const StudioColors light = StudioColors(
    ground: Color(0xFFF3F6FA),
    surface: Color(0xFFF9FBFD),
    surface2: Color(0xFFF1F2F4),
    surface3: Color(0xFFE3E5E9),
    ink: Color(0xFF0B1B33),
    ink2: Color(0xFF33445C),
    ink3: Color(0xFF566479),
    line: Color(0x1A102A54),
    line2: Color(0xFF6F7C8F),
    primary: Color(0xFF1F5FD1),
    onPrimary: Color(0xFFFFFFFF),
    go: Color(0xFF1F5FBF),
    onGo: Color(0xFFFFFFFF),
    secondary: Color(0xFF566479),
    tertiary: Color(0xFF00708A),
    clay: Color(0xFF00708A),
    onClay: Color(0xFFF3F6FA),
    leaf: Color(0xFF0E7A50),
    berry: Color(0xFF00708A),
    sky: Color(0xFF6B6400),
    ok: Color(0xFF0E7A50),
    warn: Color(0xFFA8233C),
    error: Color(0xFFA8233C),
    onError: Color(0xFFF3F6FA),
    tileSage: Color(0xFFCFE1D6),
    tilePollen: Color(0xFFCDDDF8),
    tileBloom: Color(0xFFCDDFE5),
    tileOrchid: Color(0xFFDCDBCA),
    glow: Color(0x1A1F5FD1),
    shadow: Color(0x290F2850),
  );

  /// Dark on the website ("midnight"): the default there.
  static const StudioColors dark = StudioColors(
    ground: Color(0xFF071530),
    surface: Color(0xFF0A1A38),
    surface2: Color(0xFF17294B),
    surface3: Color(0xFF203253),
    ink: Color(0xFFE6F2FF),
    ink2: Color(0xFFA9C1E0),
    ink3: Color(0xFF9CB5D8),
    line: Color(0x1FAACDFF),
    line2: Color(0x80AACDFF),
    primary: Color(0xFFA8D6FF),
    onPrimary: Color(0xFF06162F),
    go: Color(0xFF1F5FBF),
    onGo: Color(0xFFFFFFFF),
    secondary: Color(0xFF9CB5D8),
    tertiary: Color(0xFF8BE3F5),
    clay: Color(0xFF8BE3F5),
    onClay: Color(0xFF071530),
    leaf: Color(0xFF62E2B6),
    berry: Color(0xFF8BE3F5),
    sky: Color(0xFFF0EA9E),
    ok: Color(0xFF62E2B6),
    warn: Color(0xFFFF9090),
    error: Color(0xFFFF9090),
    onError: Color(0xFF071530),
    tileSage: Color(0xFF1C475C),
    tilePollen: Color(0xFF2B4468),
    tileBloom: Color(0xFF254666),
    tileOrchid: Color(0xFF384959),
    glow: Color(0x2E78B4FF),
    shadow: Color(0x99000614),
  );

  /// Ultra Dark on the website ("graphite").
  static const StudioColors ultraDark = StudioColors(
    ground: Color(0xFF0A0B0E),
    surface: Color(0xFF111317),
    surface2: Color(0xFF1F2126),
    surface3: Color(0xFF282A2F),
    ink: Color(0xFFEEF1F5),
    ink2: Color(0xFFB4BCC8),
    ink3: Color(0xFF8A93A0),
    line: Color(0x17DCE4F0),
    line2: Color(0x6BDCE4F0),
    primary: Color(0xFF7CB8FF),
    onPrimary: Color(0xFF06101F),
    go: Color(0xFF1F5FBF),
    onGo: Color(0xFFFFFFFF),
    secondary: Color(0xFF8A93A0),
    tertiary: Color(0xFF7FD8EC),
    clay: Color(0xFF7FD8EC),
    onClay: Color(0xFF0A0B0E),
    leaf: Color(0xFF52D6A2),
    berry: Color(0xFF7FD8EC),
    sky: Color(0xFFE9E59A),
    ok: Color(0xFF52D6A2),
    warn: Color(0xFFFF7D93),
    error: Color(0xFFFF7D93),
    onError: Color(0xFF0A0B0E),
    tileSage: Color(0xFF263C37),
    tilePollen: Color(0xFF2B3748),
    tileBloom: Color(0xFF2C3C44),
    tileOrchid: Color(0xFF3D3F37),
    glow: Color(0x12B4C8E6),
    shadow: Color(0x99000000),
  );

  static StudioColors of(Brightness brightness, {bool ultraDark = false}) =>
      switch (brightness) {
        Brightness.light => light,
        Brightness.dark => ultraDark ? StudioPalette.ultraDark : dark,
      };
}
