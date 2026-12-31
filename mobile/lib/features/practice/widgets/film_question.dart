import 'package:flutter/material.dart';

import '../../../core/constants/app_spacing.dart';
import '../../../core/theme/studio_theme.dart';
import '../models/play.dart';
import 'answer_option.dart';
import 'question_frame.dart';

/// What a film asks. A tap on an answer gives it.
class FilmQuestion extends StatefulWidget {
  const FilmQuestion({
    super.key,
    required this.titleKey,
    required this.film,
    required this.wrong,
    required this.isRight,
    required this.onAnswer,
    required this.onShowMe,
  });

  /// Of the question itself, for a screen reader to go to.
  final GlobalKey titleKey;
  final PlayFilm film;

  /// The wrong answers given so far.
  final Set<int> wrong;

  /// The right one has been given.
  final bool isRight;
  final ValueChanged<int> onAnswer;
  final VoidCallback onShowMe;

  @override
  State<FilmQuestion> createState() => _FilmQuestionState();
}

class _FilmQuestionState extends State<FilmQuestion> {
  final _verdictKey = GlobalKey();
  late int _wrongCount = widget.wrong.length;

  @override
  void didUpdateWidget(FilmQuestion oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.wrong.length == _wrongCount) return;
    _wrongCount = widget.wrong.length;
    // The hint can be below what is in view.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final verdict = _verdictKey.currentContext;
      if (verdict == null || !verdict.mounted) return;
      Scrollable.ensureVisible(
        verdict,
        alignmentPolicy: ScrollPositionAlignmentPolicy.keepVisibleAtEnd,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final film = widget.film;
    return SingleChildScrollView(
      padding: EdgeInsets.all(context.studio.padScreen),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 10,
        children: [
          Semantics(
            key: widget.titleKey,
            container: true,
            child: QuestionTitle(film.question),
          ),
          const SizedBox(height: 2),
          for (final (index, option) in film.options.indexed)
            AnswerOption(
              text: option,
              isAnswer: true,
              isChosen:
                  widget.wrong.contains(index) ||
                  widget.isRight && index == film.correct,
              isRight: widget.wrong.contains(index)
                  ? false
                  : widget.isRight && index == film.correct
                  ? true
                  : null,
              onTap: widget.isRight || widget.wrong.contains(index)
                  ? null
                  : () => widget.onAnswer(index),
            ),
          if (widget.wrong.isNotEmpty && !widget.isRight)
            Semantics(
              key: _verdictKey,
              container: true,
              liveRegion: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Not quite',
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: theme.colorScheme.error,
                    ),
                  ),
                  if (film.wrongHint.isNotEmpty)
                    Text(
                      film.wrongHint,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: context.studio.ink2,
                      ),
                    ),
                ],
              ),
            ),
          TextButton(
            onPressed: widget.isRight ? null : widget.onShowMe,
            style: TextButton.styleFrom(
              minimumSize: const Size.fromHeight(AppSpacing.xl2),
            ),
            child: const Text('Just show me'),
          ),
        ],
      ),
    );
  }
}
