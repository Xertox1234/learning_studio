import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../../core/constants/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/theme/studio_theme.dart';
import '../../../../shared/widgets/studio_label.dart';
import '../../../../shared/widgets/studio_surfaces.dart';
import '../../models/models.dart';
import '../forum_stats_grid.dart';

/// The member's all-time numbers in one card (`meStatsProvider` data): three
/// equal stats split by hairlines, and the earned badges beneath.
///
/// As on the website, the server's badge progress is left out: the forum
/// package counts it in plant identifications.
class ForumMyStatsCard extends StatelessWidget {
  const ForumMyStatsCard({super.key, required this.stats});

  final ForumMyStats stats;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final studio = context.studio;

    return StudioCard(
      child: Stack(
        // The card's own rounded corner cuts the mark, not the padding.
        clipBehavior: Clip.none,
        children: [
          Positioned(
            right: -22,
            top: -26,
            child: ExcludeSemantics(
              child: Icon(
                LucideIcons.code,
                size: 80,
                color: theme.colorScheme.onSurface.withValues(alpha: 0.06),
              ),
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // ink2, not StudioLabel's ink3 default, here and on the stat
              // labels: small text needs 4.5:1, and the dark sweep lifts the
              // card's fill until ink3 is about 4.1:1 (F129).
              StudioLabel('Your activity', color: studio.ink2),
              const SizedBox(height: AppSpacing.sm),
              IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _Stat(value: stats.posts, label: 'Posts'),
                    const _Rule(),
                    _Stat(value: stats.solutionsAccepted, label: 'Solutions'),
                    const _Rule(),
                    _Stat(
                      value: stats.streakDays,
                      label: 'Day streak',
                      color: studio.clay,
                    ),
                  ],
                ),
              ),
              if (stats.badges.isNotEmpty) ...[
                const SizedBox(height: AppSpacing.md),
                ForumBadgeChips(badges: stats.badges),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

class _Rule extends StatelessWidget {
  const _Rule();

  @override
  Widget build(BuildContext context) =>
      SizedBox(width: 1, child: ColoredBox(color: context.studio.line));
}

class _Stat extends StatelessWidget {
  const _Stat({required this.value, required this.label, this.color});

  final int value;
  final String label;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final studio = context.studio;
    return Expanded(
      child: Semantics(
        container: true,
        label: '$label: $value',
        excludeSemantics: true,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 4),
          child: Column(
            children: [
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  '$value',
                  style: AppTypography.h2.copyWith(
                    color: color ?? Theme.of(context).colorScheme.onSurface,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              // A third of a 320pt card at 2.0x is narrower than
              // "Solutions": wrapped, the word would split mid-word. Scale
              // the label down instead, as the number above does.
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  label,
                  textAlign: TextAlign.center,
                  style: AppTypography.meta.copyWith(color: studio.ink2),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
