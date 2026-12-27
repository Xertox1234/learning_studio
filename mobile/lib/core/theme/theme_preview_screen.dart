import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../shared/widgets/studio_label.dart';
import '../../shared/widgets/studio_surfaces.dart';
import '../../shared/widgets/clay_button.dart';
import '../constants/app_spacing.dart';
import 'app_theme.dart';
import 'studio_palette.dart';
import 'studio_theme.dart';

/// Debug-only gallery of every theme combination.
///
/// Three themes times three densities. Each tile renders the real primitives
/// (a card, the button variants, an input, chips, tiles), so it shows what the
/// colours build rather than a grid of swatches.
class ThemePreviewScreen extends StatelessWidget {
  const ThemePreviewScreen({super.key});

  static const routePath = '/debug/theme-preview';

  @override
  Widget build(BuildContext context) {
    assert(kDebugMode, 'ThemePreviewScreen must only be used in debug builds');

    final combinations = [
      for (final (name, brightness, ultraDark) in const [
        ('light', Brightness.light, false),
        ('dark', Brightness.dark, false),
        ('ultra dark', Brightness.dark, true),
      ])
        for (final density in AppDensity.values)
          (
            '$name · ${density.name}',
            AppTheme.build(brightness, density, ultraDark: ultraDark),
          ),
    ];

    return Scaffold(
      appBar: AppBar(
        title: Text('Theme preview (${combinations.length} combinations)'),
      ),
      body: ListView.separated(
        padding: const EdgeInsets.all(AppSpacing.md),
        itemCount: combinations.length,
        separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.md),
        itemBuilder: (context, i) {
          final (name, theme) = combinations[i];
          return _CombinationTile(name: name, theme: theme);
        },
      ),
    );
  }
}

class _CombinationTile extends StatelessWidget {
  const _CombinationTile({required this.name, required this.theme});

  final String name;
  final ThemeData theme;

  @override
  Widget build(BuildContext context) {
    // A real Theme + ground, so every child resolves the combination's tokens
    // exactly as it would in the app.
    return Theme(
      data: theme,
      child: Builder(
        builder: (context) {
          final ext = context.studio;
          return ClipRRect(
            borderRadius: BorderRadius.circular(AppSpacing.rMd),
            child: ColoredBox(
              color: ext.ground,
              child: StudioGround(
                child: Padding(
                  padding: EdgeInsets.all(ext.padScreen),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      StudioLabel(name),
                      SizedBox(height: ext.gapY),
                      StudioCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                const StudioTile(icon: LucideIcons.codeXml),
                                const SizedBox(width: AppSpacing.sm),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        'Text on a page',
                                        style: Theme.of(
                                          context,
                                        ).textTheme.titleMedium,
                                      ),
                                      Text(
                                        '27 questions',
                                        style: Theme.of(
                                          context,
                                        ).textTheme.bodySmall,
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                            SizedBox(height: ext.gapY),
                            Wrap(
                              spacing: AppSpacing.sm,
                              runSpacing: AppSpacing.sm,
                              children: const [
                                ClayButton(
                                  label: 'Primary',
                                  size: ClayButtonSize.small,
                                ),
                                ClayButton(
                                  label: 'Secondary',
                                  size: ClayButtonSize.small,
                                  variant: ClayButtonVariant.secondary,
                                ),
                                ClayButton(
                                  label: 'Outline',
                                  size: ClayButtonSize.small,
                                  variant: ClayButtonVariant.outline,
                                ),
                                ClayButton(
                                  label: 'Ghost',
                                  size: ClayButtonSize.small,
                                  variant: ClayButtonVariant.ghost,
                                ),
                                ClayButton(
                                  label: 'Disabled',
                                  size: ClayButtonSize.small,
                                  onPressed: null,
                                ),
                              ],
                            ),
                            SizedBox(height: ext.gapY),
                            const TextField(
                              decoration: InputDecoration(
                                labelText: 'Your answer',
                                hintText: 'e.g. <p>',
                              ),
                            ),
                            SizedBox(height: ext.gapY),
                            Wrap(
                              spacing: AppSpacing.sm,
                              children: [
                                Chip(
                                  label: const Text('Lists'),
                                  avatar: Icon(
                                    LucideIcons.list,
                                    size: AppSpacing.iconSM,
                                    color: ext.sky,
                                  ),
                                ),
                                const Chip(label: Text('Links')),
                                Chip(
                                  label: const Text('Solved'),
                                  avatar: Icon(
                                    LucideIcons.circleCheck,
                                    size: AppSpacing.iconSM,
                                    color: ext.statusOk,
                                  ),
                                ),
                              ],
                            ),
                            SizedBox(height: ext.gapY),
                            Row(
                              children: [
                                for (final tone in StudioTileTone.values) ...[
                                  StudioTile(
                                    icon: LucideIcons.star,
                                    tone: tone,
                                    size: StudioTileSize.sm,
                                  ),
                                  const SizedBox(width: AppSpacing.sm),
                                ],
                                _Swatch(color: ext.clay, label: 'clay'),
                                const SizedBox(width: AppSpacing.xs),
                                _Swatch(color: ext.berry, label: 'berry'),
                                const SizedBox(width: AppSpacing.xs),
                                _Swatch(
                                  color: theme.colorScheme.error,
                                  label: 'error',
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _Swatch extends StatelessWidget {
  const _Swatch({required this.color, required this.label});
  final Color color;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: label,
      child: Container(
        width: 24,
        height: 24,
        decoration: BoxDecoration(
          color: color,
          borderRadius: BorderRadius.circular(AppSpacing.rXs),
          border: Border.all(color: context.studio.line),
        ),
      ),
    );
  }
}
