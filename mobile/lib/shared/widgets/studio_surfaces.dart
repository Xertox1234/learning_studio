import 'package:flutter/material.dart';
import '../../core/constants/app_spacing.dart';
import '../../core/theme/studio_palette.dart';
import '../../core/theme/studio_theme.dart';

/// The page glow, the raised card and the icon tile.

/// The ambient glow behind a page (`--gt-grad-ambient` on the website).
///
/// Paints under [child] and ignores touches: one radial off the top-left
/// corner. It is still, because a moving full-screen gradient costs battery.
class StudioGround extends StatelessWidget {
  const StudioGround({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final glow = context.studio.glow;
    return Stack(
      children: [
        Positioned.fill(
          child: IgnorePointer(
            child: DecoratedBox(
              decoration: BoxDecoration(
                // radial-gradient(70rem 40rem at 15% -20%, …)
                gradient: RadialGradient(
                  center: const Alignment(-0.7, -1.4),
                  radius: 1.2,
                  colors: [glow, glow.withValues(alpha: 0)],
                  stops: const [0.0, 0.6],
                ),
              ),
            ),
          ),
        ),
        child,
      ],
    );
  }
}

/// A raised surface: panel fill, soft light and a hairline border.
///
/// Use this rather than a stock `Card`, which stays flat.
///
/// Set [onTap] for a row/card that navigates: that adds the ink response and
/// the brighter [StudioTheme.line2] border that the web's
/// `.studio-interactive` applies on hover. Flutter has no hover on touch, so
/// the pressed state carries that job.
class StudioCard extends StatefulWidget {
  const StudioCard({
    super.key,
    required this.child,
    this.onTap,
    this.radius = AppSpacing.rMd,
    this.padding,
    this.elevation = 1,
    this.semanticLabel,
    this.accentBorder,
  });

  final Widget child;
  final VoidCallback? onTap;
  final double radius;

  /// Replaces the tokenised hairline with a 1.5px accent, for a card the
  /// design calls out — an accepted solution, a selected option. The web does
  /// this with `border-color: var(--gt-secondary)` on the same surface, so the
  /// fill and light stay; only the edge changes.
  final Color? accentBorder;

  /// Defaults to the density's card padding (`ext.padCard`).
  final EdgeInsetsGeometry? padding;

  /// Shadow level 0–3, matching `--gt-shadow-1..3`. 0 paints no shadow.
  final int elevation;

  final String? semanticLabel;

  @override
  State<StudioCard> createState() => _StudioCardState();
}

class _StudioCardState extends State<StudioCard> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final ext = context.studio;
    final shadow = switch (widget.elevation) {
      <= 0 => const <BoxShadow>[],
      1 => ext.shadow1,
      2 => ext.shadow2,
      _ => ext.shadow3,
    };
    final radius = BorderRadius.circular(widget.radius);

    Widget content = Padding(
      padding: widget.padding ?? EdgeInsets.all(ext.padCard),
      child: widget.child,
    );

    if (widget.onTap != null) {
      content = InkWell(
        onTap: widget.onTap,
        onHighlightChanged: (v) => setState(() => _pressed = v),
        borderRadius: radius,
        // The app-wide focus accent — the web rings everything in secondary.
        focusColor: ext.glow,
        splashColor: Theme.of(
          context,
        ).colorScheme.primary.withValues(alpha: 0.10),
        highlightColor: Theme.of(
          context,
        ).colorScheme.primary.withValues(alpha: 0.06),
        child: content,
      );
    }

    return Semantics(
      label: widget.semanticLabel,
      button: widget.onTap != null,
      child: DecoratedBox(
        decoration: ext.cardDecoration(
          radius: widget.radius,
          borderColor: widget.accentBorder ?? (_pressed ? ext.line2 : ext.line),
          borderWidth: widget.accentBorder != null ? 1.5 : 1.0,
          shadow: shadow,
        ),
        // The sweep is a SECOND layer: a BoxDecoration cannot put a gradient over
        // its own colour.
        child: DecoratedBox(
          decoration: ext.cardSweepDecoration(radius: widget.radius),
          child: ClipRRect(
            borderRadius: radius,
            // Ink and tile colours are painted on the nearest Material; without
            // this one they would land behind the card's own fill.
            child: Material(type: MaterialType.transparency, child: content),
          ),
        ),
      ),
    );
  }
}

/// An accent icon tile (`--gt-tile-*`) — the web's `Tile` primitive.
///
/// A small tinted square behind an icon, used to give a row or stat a colour
/// identity.
class StudioTile extends StatelessWidget {
  const StudioTile({
    super.key,
    required this.icon,
    this.tone = StudioTileTone.sage,
    this.size = StudioTileSize.md,
  });

  final IconData icon;
  final StudioTileTone tone;
  final StudioTileSize size;

  @override
  Widget build(BuildContext context) {
    final (box, radius, iconSize) = switch (size) {
      StudioTileSize.sm => (36.0, AppSpacing.rTileSm, AppSpacing.iconSM),
      StudioTileSize.md => (46.0, AppSpacing.rTileMd, AppSpacing.iconLG),
    };
    return Container(
      width: box,
      height: box,
      decoration: BoxDecoration(
        color: context.studio.tile(tone),
        borderRadius: BorderRadius.circular(radius),
      ),
      child: Icon(
        icon,
        size: iconSize,
        color: Theme.of(context).colorScheme.onSurface,
      ),
    );
  }
}

/// Tile box sizes, mirroring the web's `TILE_BOX` (36px / 46px).
enum StudioTileSize { sm, md }
