/// Spacing, radius and icon scales. The radii are those of `DESIGN.md`
/// (`rounded:`), except [rXl] and the tile pair.
///
/// Spacing that varies by density (card padding, screen padding, vertical gap)
/// comes from `context.studio` (`padCard`, `padScreen`, `gapY`) instead.
class AppSpacing {
  AppSpacing._();

  // ── spacing scale (4px base) ──────────────────────────────────────────────
  static const double xs = 4.0;
  static const double sm = 8.0;
  static const double md = 16.0;
  static const double lg = 24.0;
  static const double xl = 32.0;
  static const double xl2 = 48.0;
  static const double xl3 = 64.0;

  // ── radius scale ───────────────────────────────────
  /// Chips, badges, small inline controls.
  static const double rXs = 7.0;

  /// Inputs' inner elements, code blocks, small tiles.
  static const double rSm = 10.0;

  /// The default card radius.
  static const double rMd = 16.0;

  /// Hero cards, sheets, dialogs.
  static const double rLg = 20.0;

  /// The largest panels.
  static const double rXl = 28.0;

  /// Fully rounded — buttons and pills.
  static const double rPill = 999.0;

  /// Accent icon tiles, tuned to the tile box rather than the card scale.
  static const double rTileSm = 11.0;
  static const double rTileMd = 14.0;

  // ── icon sizes ────────────────────────────────────────────────────────────
  /// Inline with body text.
  static const double iconSM = 16.0;

  /// The default UI icon size — nav bar, buttons, list rows.
  static const double iconMD = 20.0;

  /// Accent-tile and card-header icons.
  static const double iconLG = 24.0;

  /// Empty-state and hero illustrations.
  static const double iconXL = 48.0;
}
