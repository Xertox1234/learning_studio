import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/studio_theme.dart';
import '../../forum/widgets/forum_html_text.dart';
import '../models/practice_set.dart';
import '../services/play_sounds.dart';
import 'answer_option.dart';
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
              AnswerOption(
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
