import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/studio_theme.dart';
import '../../../shared/widgets/studio_surfaces.dart';
import '../../forum/widgets/forum_html_text.dart';
import '../models/practice_set.dart';
import '../services/play_sounds.dart';
import 'code_text.dart';
import 'question_frame.dart';

/// Called with each checked answer: whether it was right, and whether a hint
/// had been used by then.
typedef OnChecked =
    void Function({required bool correct, required bool helped});

/// A question with a few answers to choose from.
class QuizQuestion extends ConsumerStatefulWidget {
  const QuizQuestion({
    super.key,
    required this.card,
    required this.onChecked,
    required this.onContinue,
    required this.onAskForum,
  });

  final QuizCard card;
  final OnChecked onChecked;
  final VoidCallback onContinue;
  final VoidCallback onAskForum;

  @override
  ConsumerState<QuizQuestion> createState() => _QuizQuestionState();
}

class _QuizQuestionState extends ConsumerState<QuizQuestion> {
  int? _chosen;
  bool _checked = false;

  bool get _isRight => _chosen == widget.card.correct;

  void _choose(int index) {
    playEffect(ref, PlaySound.tick);
    setState(() => _chosen = index);
  }

  void _check() {
    setState(() => _checked = true);
    widget.onChecked(correct: _isRight, helped: false);
  }

  void _tryAgain() => setState(() {
    _checked = false;
    _chosen = null;
  });

  @override
  Widget build(BuildContext context) {
    final card = widget.card;
    final ext = context.studio;
    return QuestionFrame(
      bar: _checked
          ? VerdictBar(
              isRight: _isRight,
              title: _isRight ? 'Correct' : 'Not quite',
              detail: !_isRight
                  ? Text(
                      'Look at the question again and choose another answer.',
                      style: TextStyle(color: ext.ink2),
                    )
                  : card.explanation.isEmpty
                  ? null
                  : ForumHtmlText(card.explanation, codeBackground: false),
              onNext: _isRight ? widget.onContinue : _tryAgain,
              onAskForum: widget.onAskForum,
            )
          : CheckBar(onCheck: _chosen == null ? null : _check),
      children: [
        QuestionTitle(card.question),
        Column(
          spacing: 10,
          children: [
            for (final (index, option) in card.options.indexed)
              _Option(
                text: option,
                isChosen: _chosen == index,
                isRight: _checked && _chosen == index ? _isRight : null,
                onTap: _checked ? null : () => _choose(index),
              ),
          ],
        ),
      ],
    );
  }
}

class _Option extends StatelessWidget {
  const _Option({
    required this.text,
    required this.isChosen,
    required this.isRight,
    required this.onTap,
  });

  final String text;
  final bool isChosen;

  /// Null until it has been checked.
  final bool? isRight;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ext = context.studio;
    final color = switch (isRight) {
      true => ext.statusOk,
      false => theme.colorScheme.error,
      null => theme.colorScheme.primary,
    };
    return Semantics(
      container: true,
      inMutuallyExclusiveGroup: true,
      checked: isChosen,
      enabled: onTap != null,
      onTap: onTap,
      label: switch (isRight) {
        true => '$text, right',
        false => '$text, not right',
        null => text,
      },
      excludeSemantics: true,
      child: StudioCard(
        onTap: onTap,
        accentBorder: isChosen ? color : null,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Row(
          spacing: 12,
          children: [
            Container(
              width: 22,
              height: 22,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(
                  color: isChosen ? color : ext.line2,
                  width: isChosen ? 6 : 1.5,
                ),
              ),
            ),
            Expanded(
              child: CodeText(
                text,
                style: theme.textTheme.bodyLarge?.copyWith(
                  color: theme.colorScheme.onSurface,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
