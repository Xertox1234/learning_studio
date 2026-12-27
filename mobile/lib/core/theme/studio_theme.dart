import 'dart:ui';
import 'package:flutter/material.dart';
import '../constants/app_spacing.dart';
import 'studio_palette.dart';

/// Layout density. Mirrors the web's `[data-density]` blocks; `cozy` is the
/// default on both platforms.
enum AppDensity { comfortable, cozy, compact }

/// The colours and spacing that `ColorScheme` has no slot for.
///
/// `ColorScheme` carries the roles Material understands (surface, primary,
/// error); the rest is here: the second and third text colours, the accents,
/// the borders, the shadows, the tile fills and the spacing of each density.
///
/// Read it with `context.studio`, which falls back to [fallback] when a widget
/// test pumps a bare `ThemeData`.
class StudioTheme extends ThemeExtension<StudioTheme> {
  const StudioTheme({
    required this.ground,
    required this.surface,
    required this.surface2,
    required this.surface3,
    required this.ink2,
    required this.ink3,
    required this.line,
    required this.line2,
    required this.clay,
    required this.onClay,
    required this.berry,
    required this.sky,
    required this.leaf,
    required this.statusOk,
    required this.statusWarn,
    required this.go,
    required this.onGo,
    required this.tiles,
    required this.glow,
    required this.shadow1,
    required this.shadow2,
    required this.shadow3,
    required this.padCard,
    required this.padScreen,
    required this.gapY,
  });

  /// Page ground — behind the whole app, under every surface.
  final Color ground;

  /// The fill of a card (`ColorScheme.surface`).
  final Color surface;

  /// Raised and highest surfaces (`--gt-surface-2` / `--gt-surface-3`).
  final Color surface2, surface3;

  /// Secondary and muted ink.
  final Color ink2, ink3;

  /// Tokenised borders. Both carry alpha and are meant to sit over a surface.
  final Color line, line2;

  /// Warm accent with its own foreground.
  final Color clay, onClay;

  /// Small-element accents.
  final Color berry, sky, leaf;

  /// Status accents. `error` stays on `ColorScheme.error`.
  final Color statusOk, statusWarn;

  /// The main button of a screen, and the text on it.
  final Color go, onGo;

  /// Tile fills, in the order of [StudioTileTone].
  final List<Color> tiles;

  /// The soft light at the top left of the page and of each card.
  final Color glow;

  /// The three shadow levels.
  final List<BoxShadow> shadow1, shadow2, shadow3;

  /// Density-dependent spacing.
  final double padCard, padScreen, gapY;

  /// The fill of an accent tile. The icon on it is `ColorScheme.onSurface`.
  Color tile(StudioTileTone tone) => tiles[tone.index];

  /// A highlight from just off the top-left corner, so a card reads as lit
  /// rather than flat: `radial-gradient(120% 90% at 12% -10%, …)`.
  RadialGradient get sweepGradient => RadialGradient(
    center: const Alignment(-0.76, -1.2),
    radius: 1.2,
    colors: [glow, glow.withValues(alpha: 0)],
    stops: const [0.0, 0.55],
  );

  /// The complete card material: panel fill and a hairline border.
  ///
  /// `Container` takes a single `decoration`, so the sweep is applied by
  /// [cardSweepDecoration] in a stacked child rather than a second background
  /// layer — see `StudioCard`.
  BoxDecoration cardDecoration({
    double radius = AppSpacing.rMd,
    Color? borderColor,
    double borderWidth = 1.0,
    List<BoxShadow>? shadow,
  }) => BoxDecoration(
    color: surface,
    borderRadius: BorderRadius.circular(radius),
    border: Border.all(color: borderColor ?? line, width: borderWidth),
    boxShadow: shadow,
  );

  /// The sweep highlight, to be painted over [cardDecoration].
  BoxDecoration cardSweepDecoration({double radius = AppSpacing.rMd}) =>
      BoxDecoration(
        gradient: sweepGradient,
        borderRadius: BorderRadius.circular(radius),
      );

  factory StudioTheme.fromColors({
    required StudioColors colors,
    required AppDensity density,
  }) {
    // Mirrors the web's `[data-density]` blocks exactly.
    final (padCard, padScreen, gapY) = switch (density) {
      AppDensity.comfortable => (18.0, 18.0, 14.0),
      AppDensity.cozy => (16.0, 16.0, 12.0),
      AppDensity.compact => (12.0, 14.0, 10.0),
    };

    // The three levels of `forum.css` (`--gt-shadow-1..3`).
    BoxShadow level(double y, double blur, double spread) => BoxShadow(
      color: colors.shadow,
      offset: Offset(0, y),
      blurRadius: blur,
      spreadRadius: spread,
    );

    return StudioTheme(
      ground: colors.ground,
      surface: colors.surface,
      surface2: colors.surface2,
      surface3: colors.surface3,
      ink2: colors.ink2,
      ink3: colors.ink3,
      line: colors.line,
      line2: colors.line2,
      clay: colors.clay,
      onClay: colors.onClay,
      berry: colors.berry,
      sky: colors.sky,
      leaf: colors.leaf,
      statusOk: colors.ok,
      statusWarn: colors.warn,
      go: colors.go,
      onGo: colors.onGo,
      tiles: [
        colors.tileSage,
        colors.tilePollen,
        colors.tileBloom,
        colors.tileOrchid,
      ],
      glow: colors.glow,
      shadow1: [level(1, 2, 0)],
      shadow2: [level(6, 18, -6)],
      shadow3: [level(16, 40, -12)],
      padCard: padCard,
      padScreen: padScreen,
      gapY: gapY,
    );
  }

  /// Used when a widget renders outside a themed tree (several widget tests
  /// pump a bare `ThemeData`). Dark Studio at cozy density — the app defaults —
  /// so a test that forgets the theme still sees real design-system values
  /// rather than a stand-in palette that hides colour bugs.
  static final StudioTheme fallback = StudioTheme.fromColors(
    colors: StudioPalette.dark,
    density: AppDensity.cozy,
  );

  @override
  StudioTheme copyWith({
    Color? ground,
    Color? surface,
    Color? surface2,
    Color? surface3,
    Color? ink2,
    Color? ink3,
    Color? line,
    Color? line2,
    Color? clay,
    Color? onClay,
    Color? berry,
    Color? sky,
    Color? leaf,
    Color? statusOk,
    Color? statusWarn,
    Color? go,
    Color? onGo,
    List<Color>? tiles,
    Color? glow,
    List<BoxShadow>? shadow1,
    List<BoxShadow>? shadow2,
    List<BoxShadow>? shadow3,
    double? padCard,
    double? padScreen,
    double? gapY,
  }) {
    return StudioTheme(
      ground: ground ?? this.ground,
      surface: surface ?? this.surface,
      surface2: surface2 ?? this.surface2,
      surface3: surface3 ?? this.surface3,
      ink2: ink2 ?? this.ink2,
      ink3: ink3 ?? this.ink3,
      line: line ?? this.line,
      line2: line2 ?? this.line2,
      clay: clay ?? this.clay,
      onClay: onClay ?? this.onClay,
      berry: berry ?? this.berry,
      sky: sky ?? this.sky,
      leaf: leaf ?? this.leaf,
      statusOk: statusOk ?? this.statusOk,
      statusWarn: statusWarn ?? this.statusWarn,
      go: go ?? this.go,
      onGo: onGo ?? this.onGo,
      tiles: tiles ?? this.tiles,
      glow: glow ?? this.glow,
      shadow1: shadow1 ?? this.shadow1,
      shadow2: shadow2 ?? this.shadow2,
      shadow3: shadow3 ?? this.shadow3,
      padCard: padCard ?? this.padCard,
      padScreen: padScreen ?? this.padScreen,
      gapY: gapY ?? this.gapY,
    );
  }

  @override
  StudioTheme lerp(StudioTheme? other, double t) {
    if (other == null) return this;
    return StudioTheme(
      ground: Color.lerp(ground, other.ground, t)!,
      surface: Color.lerp(surface, other.surface, t)!,
      surface2: Color.lerp(surface2, other.surface2, t)!,
      surface3: Color.lerp(surface3, other.surface3, t)!,
      ink2: Color.lerp(ink2, other.ink2, t)!,
      ink3: Color.lerp(ink3, other.ink3, t)!,
      line: Color.lerp(line, other.line, t)!,
      line2: Color.lerp(line2, other.line2, t)!,
      clay: Color.lerp(clay, other.clay, t)!,
      onClay: Color.lerp(onClay, other.onClay, t)!,
      berry: Color.lerp(berry, other.berry, t)!,
      sky: Color.lerp(sky, other.sky, t)!,
      leaf: Color.lerp(leaf, other.leaf, t)!,
      statusOk: Color.lerp(statusOk, other.statusOk, t)!,
      statusWarn: Color.lerp(statusWarn, other.statusWarn, t)!,
      go: Color.lerp(go, other.go, t)!,
      onGo: Color.lerp(onGo, other.onGo, t)!,
      tiles: [
        for (var i = 0; i < tiles.length; i++)
          Color.lerp(tiles[i], other.tiles[i], t)!,
      ],
      glow: Color.lerp(glow, other.glow, t)!,
      shadow1: BoxShadow.lerpList(shadow1, other.shadow1, t)!,
      shadow2: BoxShadow.lerpList(shadow2, other.shadow2, t)!,
      shadow3: BoxShadow.lerpList(shadow3, other.shadow3, t)!,
      padCard: lerpDouble(padCard, other.padCard, t)!,
      padScreen: lerpDouble(padScreen, other.padScreen, t)!,
      gapY: lerpDouble(gapY, other.gapY, t)!,
    );
  }
}

/// Terse access to the Studio tokens: `context.studio.ink2`.
extension StudioThemeAccess on BuildContext {
  StudioTheme get studio =>
      Theme.of(this).extension<StudioTheme>() ?? StudioTheme.fallback;
}
