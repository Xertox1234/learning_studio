import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/constants/app_spacing.dart';
import '../../../core/routing/app_router.dart';
import '../../../core/theme/studio_theme.dart';
import '../../../shared/widgets/studio_surfaces.dart';
import '../../auth/sign_in_prompt.dart';
import '../../forum/providers/forum_providers.dart';
import '../models/practice_set.dart';
import '../services/practice_service.dart';
import '../widgets/practice_parts.dart';
import '../widgets/puzzle_question.dart';
import '../widgets/quiz_question.dart';

/// One practice set, a question at a time, and then how it went.
class PracticeSetScreen extends ConsumerStatefulWidget {
  const PracticeSetScreen({super.key});

  @override
  ConsumerState<PracticeSetScreen> createState() => _PracticeSetScreenState();
}

class _PracticeSetScreenState extends ConsumerState<PracticeSetScreen> {
  /// The set being answered. It is kept here, so that a new one chosen for the
  /// Practice tab does not change it halfway.
  PracticeSet? _set;
  String? _viewer;
  int _index = 0;

  /// Whether each question's first try was right without a hint, by card id.
  final Map<int, bool> _good = {};

  void _onChecked(
    PracticeSet set,
    PracticeCard card, {
    required bool correct,
    required bool helped,
  }) {
    if (_good.containsKey(card.id)) return;
    _good[card.id] = correct && !helped;
    ref
        .read(practiceAnswersProvider)
        .save(
          setId: set.id,
          question: card.id,
          correct: correct,
          helped: helped,
        );
  }

  void _another() {
    refreshPractice(ref);
    setState(_clear);
  }

  void _clear() {
    _set = null;
    _index = 0;
    _good.clear();
  }

  void _close() {
    if (context.canPop()) return context.pop();
    refreshPractice(ref);
    context.go(AppRoutes.practice);
  }

  @override
  Widget build(BuildContext context) {
    final viewer = ref.watch(forumViewerProvider);
    if (viewer != _viewer) {
      _viewer = viewer;
      _clear();
    }
    if (viewer == null) {
      return _page(
        const SignInPrompt(
          icon: LucideIcons.codeXml,
          title: 'Sign in to practise',
          message: 'Practice uses the lessons you have finished.',
        ),
      );
    }
    final next = ref.watch(practiceSetProvider(viewer));
    if (!next.isLoading && !next.hasError) _set ??= next.value;
    final set = _set;
    if (set == null) {
      return _page(
        next.isLoading
            ? const Center(
                child: CircularProgressIndicator(
                  semanticsLabel: 'Choosing your questions',
                ),
              )
            : _scroll(
                PracticeMessage.error(
                  next.error!,
                  onRetry: () => refreshPractice(ref),
                ),
              ),
      );
    }
    if (set.cards.isEmpty) {
      return _page(
        _scroll(
          PracticeMessage.nothingDue(
            action: FilledButton(onPressed: _close, child: const Text('Done')),
          ),
        ),
      );
    }
    if (_index == set.cards.length) {
      return _page(
        _scroll(
          _Results(set: set, good: _good, onDone: _close, onAnother: _another),
        ),
      );
    }
    final card = set.cards[_index];
    void onChecked({required bool correct, required bool helped}) =>
        _onChecked(set, card, correct: correct, helped: helped);
    void onContinue() => setState(() => _index++);
    void onAskForum() => askForum(
      context,
      ref,
      question: switch (card) {
        QuizCard(:final question) => question,
        PuzzleCard(:final title) => title,
      },
    );
    // A set can hold a card twice in a row only by another set following it,
    // so its place in the set is what tells two questions apart.
    final key = ValueKey((set.id, _index));
    return _page(
      switch (card) {
        QuizCard() => QuizQuestion(
          key: key,
          card: card,
          onChecked: onChecked,
          onContinue: onContinue,
          onAskForum: onAskForum,
        ),
        PuzzleCard() => PuzzleQuestion(
          key: key,
          card: card,
          onChecked: onChecked,
          onContinue: onContinue,
          onAskForum: onAskForum,
        ),
      },
      progress: _Progress(index: _index, length: set.cards.length),
      hasBar: true,
    );
  }

  /// However it is closed, the Practice tab behind it needs a new set.
  /// [hasBar]: the page ends in a bar that fills the bottom of the screen and
  /// keeps its own buttons clear of the edge.
  Widget _page(Widget body, {Widget? progress, bool hasBar = false}) =>
      PopScope(
        onPopInvokedWithResult: (didPop, _) {
          if (didPop) refreshPractice(ref);
        },
        child: Scaffold(
          appBar: AppBar(
            automaticallyImplyLeading: false,
            leading: IconButton(
              tooltip: 'Close practice',
              onPressed: _close,
              icon: const Icon(LucideIcons.x),
            ),
            titleSpacing: 0,
            title: progress,
          ),
          body: SafeArea(bottom: !hasBar, child: body),
        ),
      );

  Widget _scroll(Widget child) => Center(
    child: SingleChildScrollView(
      padding: EdgeInsets.all(context.studio.padScreen),
      child: child,
    ),
  );
}

/// The questions of the set as dots on a line, and which one this is.
class _Progress extends StatelessWidget {
  const _Progress({required this.index, required this.length});

  final int index;
  final int length;

  @override
  Widget build(BuildContext context) {
    final ext = context.studio;
    final accent = Theme.of(context).colorScheme.primary;
    return Semantics(
      container: true,
      header: true,
      label: 'Question ${index + 1} of $length',
      excludeSemantics: true,
      child: Padding(
        padding: const EdgeInsets.only(right: AppSpacing.md),
        child: Row(
          children: [
            Expanded(
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (var i = 0; i < length; i++) ...[
                    if (i > 0)
                      Flexible(
                        child: Container(
                          constraints: const BoxConstraints(maxWidth: 26),
                          height: 2,
                          color: i <= index ? accent : ext.line,
                        ),
                      ),
                    Container(
                      width: 12,
                      height: 12,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: i < index ? accent : null,
                        border: i > index
                            ? Border.all(color: ext.line2, width: 1.5)
                            : Border.all(color: accent, width: 2),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Text(
              '${index + 1} of $length',
              style: Theme.of(
                context,
              ).textTheme.bodySmall?.copyWith(color: ext.ink3),
            ),
          ],
        ),
      ),
    );
  }
}

class _Results extends StatelessWidget {
  const _Results({
    required this.set,
    required this.good,
    required this.onDone,
    required this.onAnother,
  });

  final PracticeSet set;
  final Map<int, bool> good;
  final VoidCallback onDone;
  final VoidCallback onAnother;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ext = context.studio;
    final right = good.values.where((good) => good).length;
    final length = set.cards.length;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Alto(height: 220),
        Text(
          length == 1
              ? "That's your question"
              : "That's your ${numberInWords(length).toLowerCase()}",
          style: theme.textTheme.headlineMedium,
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: AppSpacing.xs),
        Text(
          right == length
              ? 'All right first time, without a hint.'
              : '${numberInWords(right)} right first time, without a hint.',
          style: theme.textTheme.bodyMedium?.copyWith(color: ext.ink2),
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: AppSpacing.lg),
        Text('What you practised', style: theme.textTheme.titleMedium),
        const SizedBox(height: AppSpacing.sm),
        StudioCard(
          padding: EdgeInsets.symmetric(horizontal: ext.padCard, vertical: 4),
          child: Column(
            children: [
              for (final (i, skill) in set.results(good).indexed) ...[
                if (i > 0) const Divider(height: 1),
                _SkillRow(name: skill.name, wentWell: skill.wentWell),
              ],
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        FilledButton(onPressed: onDone, child: const Text('Done')),
        const SizedBox(height: AppSpacing.sm),
        OutlinedButton(
          onPressed: onAnother,
          child: const Text('More practice'),
        ),
      ],
    );
  }
}

class _SkillRow extends StatelessWidget {
  const _SkillRow({required this.name, required this.wentWell});

  final String name;
  final bool wentWell;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ext = context.studio;
    return MergeSemantics(
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          spacing: 12,
          children: [
            Icon(
              wentWell ? LucideIcons.check : LucideIcons.rotateCcw,
              size: AppSpacing.iconMD,
              color: wentWell ? ext.statusOk : ext.ink3,
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    name,
                    style: theme.textTheme.bodyLarge?.copyWith(
                      color: theme.colorScheme.onSurface,
                    ),
                  ),
                  Text(
                    wentWell ? 'Got it' : 'Comes back soon',
                    style: theme.textTheme.bodySmall?.copyWith(color: ext.ink3),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
