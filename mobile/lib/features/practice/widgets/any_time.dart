import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/constants/app_spacing.dart';
import '../../../core/routing/app_router.dart';
import '../../../core/theme/studio_theme.dart';
import '../../../services/api_service.dart';
import '../../../shared/widgets/studio_surfaces.dart';
import '../models/play.dart';
import '../services/play_service.dart';
import 'round_end.dart';
import 'round_starter.dart';

/// Whether this app can play the films yet.
const filmsInPlay = false;

/// The part of the Practice tab with something to do at any time: a subject,
/// and puzzles or a film from it.
class AnyTime extends ConsumerStatefulWidget {
  const AnyTime({super.key, required this.overview});

  /// With at least one subject.
  final PlayOverview overview;

  @override
  ConsumerState<AnyTime> createState() => _AnyTimeState();
}

class _AnyTimeState extends ConsumerState<AnyTime> with RoundStarter {
  Future<void> _start(PlayActivity activity, PlaySubject subject) async {
    final start = await startRound(activity, subject.id);
    if (start == null || !mounted) return;
    if (start.round == null && start.freeRoundsLeft != 0) {
      // What there is to play has changed.
      ref.invalidate(playOverviewProvider);
      return;
    }
    await context.push(AppRoutes.practiceRound, extra: start);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final PlayOverview(:subjects, freeRoundsLeft: left) = widget.overview;
    final chosen = ref.watch(playSubjectChoiceProvider);
    final subject = subjects.firstWhere(
      (subject) => subject.id == chosen,
      orElse: () => subjects.first,
    );

    Widget activity(
      PlayActivity activity, {
      required String title,
      required String text,
      required Widget art,
    }) {
      final reason = !subject.has(activity)
          ? 'None for ${subject.title} yet'
          : activity == PlayActivity.film && !filmsInPlay
          ? 'Coming soon'
          : null;
      return _Activity(
        title: title,
        text: reason ?? text,
        art: art,
        isStarting: starting == activity,
        onTap: reason == null && starting == null
            ? () => _start(activity, subject)
            : null,
        isDim: reason != null,
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: AppSpacing.sm,
      children: [
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: AppSpacing.md,
          children: [
            Semantics(
              header: true,
              child: Text('Any time', style: theme.textTheme.titleLarge),
            ),
            if (left != null) RoundsLeft(left: left),
          ],
        ),
        if (left != null) RoundsBar(left: left),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          clipBehavior: Clip.none,
          child: Row(
            spacing: AppSpacing.sm,
            children: [
              for (final option in subjects)
                ChoiceChip(
                  label: Text(option.title),
                  selected: option == subject,
                  showCheckmark: false,
                  selectedColor: theme.colorScheme.primary,
                  labelStyle: option == subject
                      ? TextStyle(color: theme.colorScheme.onPrimary)
                      : null,
                  onSelected: (_) => ref
                      .read(playSubjectChoiceProvider.notifier)
                      .choose(option.id),
                ),
            ],
          ),
        ),
        activity(
          PlayActivity.puzzles,
          title: 'Quick puzzles',
          text: 'Five to tap. About 2 minutes.',
          art: const _Pieces(),
        ),
        activity(
          PlayActivity.film,
          title: 'Watch and answer',
          text: 'One short film with one question.',
          art: Image.asset(
            'assets/tutor/film.webp',
            fit: BoxFit.cover,
            alignment: const Alignment(-0.64, 0),
            excludeFromSemantics: true,
          ),
        ),
      ],
    );
  }
}

/// The overview could not be loaded, while Alto's set could.
class AnyTimeFailed extends StatelessWidget {
  const AnyTimeFailed({super.key, required this.error, required this.onRetry});

  final Object error;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final error = this.error;
    return StudioCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: AppSpacing.sm,
        children: [
          Text(
            'Puzzles and films could not be loaded',
            style: theme.textTheme.titleMedium,
          ),
          Text(
            error is ApiException
                ? error.message
                : 'Something went wrong. Please try again.',
            style: theme.textTheme.bodyMedium?.copyWith(
              color: context.studio.ink2,
            ),
          ),
          OutlinedButton(onPressed: onRetry, child: const Text('Try again')),
        ],
      ),
    );
  }
}

class _Activity extends StatelessWidget {
  const _Activity({
    required this.title,
    required this.text,
    required this.art,
    required this.isStarting,
    required this.isDim,
    required this.onTap,
  });

  final String title;

  /// What it is, or why it cannot be started.
  final String text;
  final Widget art;
  final bool isStarting;
  final bool isDim;
  final VoidCallback? onTap;

  static const _height = 106.0;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ext = context.studio;
    return Semantics(
      container: true,
      button: true,
      enabled: onTap != null,
      child: StudioCard(
        onTap: onTap,
        padding: EdgeInsets.zero,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: _height),
          child: Row(
            children: [
              // Large text needs its room.
              if (MediaQuery.textScalerOf(context).scale(16) < 24)
                Opacity(
                  opacity: isDim ? 0.4 : 1,
                  child: Container(
                    width: 118,
                    height: _height,
                    color: ext.surface2,
                    child: art,
                  ),
                ),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: theme.textTheme.titleMedium?.copyWith(
                          color: isDim ? ext.ink3 : null,
                        ),
                      ),
                      Text(
                        text,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: isDim ? ext.ink3 : ext.ink2,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              if (isStarting)
                const Padding(
                  padding: EdgeInsets.only(right: AppSpacing.md),
                  child: SizedBox.square(
                    dimension: 22,
                    child: CircularProgressIndicator(
                      strokeWidth: 2.5,
                      semanticsLabel: 'Starting',
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// A list with a piece missing.
class _Pieces extends StatelessWidget {
  const _Pieces();

  @override
  Widget build(BuildContext context) {
    final ext = context.studio;
    Widget piece(String? tag) => Container(
      width: 58,
      height: 24,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: tag == null ? null : ext.surface,
        border: Border.all(color: tag == null ? ext.line : ext.line2),
        borderRadius: BorderRadius.circular(8),
      ),
      child: tag == null
          ? null
          : Text(
              tag,
              textScaler: TextScaler.noScaling,
              style: TextStyle(
                fontFamily: 'JetBrainsMono',
                fontSize: 13,
                color: Theme.of(context).colorScheme.primary,
              ),
            ),
    );
    return ExcludeSemantics(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        spacing: 7,
        children: [piece('<ul>'), piece(null), piece('</ul>')],
      ),
    );
  }
}
