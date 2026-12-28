import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/theme/studio_theme.dart';
import '../models/practice_set.dart';
import '../models/puzzle.dart';
import '../models/puzzle_answer.dart';
import 'code_keys.dart';
import 'code_text.dart';
import 'piece_bank.dart';
import 'puzzle_code.dart';
import 'question_frame.dart';
import 'quiz_question.dart' show OnChecked;

/// Code with gaps, to fill by tapping pieces or by typing.
class PuzzleQuestion extends StatefulWidget {
  const PuzzleQuestion({
    super.key,
    required this.card,
    required this.onChecked,
    required this.onContinue,
    required this.onAskForum,
  });

  final PuzzleCard card;
  final OnChecked onChecked;
  final VoidCallback onContinue;
  final VoidCallback onAskForum;

  @override
  State<PuzzleQuestion> createState() => _PuzzleQuestionState();
}

class _PuzzleQuestionState extends State<PuzzleQuestion> {
  late final PuzzleAnswer _answer = PuzzleAnswer(widget.card.puzzle)
    ..addListener(_showTyped);

  /// In the order of the code.
  late final Map<String, TypedGap> _typedGaps = {
    for (final gap in widget.card.puzzle.gaps)
      if (gap.answer is TypedAnswer)
        gap.id: (controller: TextEditingController(), focus: FocusNode()),
  };

  /// The field being typed in. A set, because a field can report its new focus
  /// before the last one reports losing it.
  final Set<GapField> _focused = {};

  @override
  void dispose() {
    for (final gap in _typedGaps.values) {
      gap.controller.dispose();
      gap.focus.dispose();
    }
    _answer.dispose();
    super.dispose();
  }

  void _onFocusChange(GapField field, {required bool hasFocus}) =>
      setState(() => hasFocus ? _focused.add(field) : _focused.remove(field));

  /// A hint can fill a gap, so the fields follow the answer.
  void _showTyped() {
    for (final MapEntry(key: id, value: gap) in _typedGaps.entries) {
      final text = _answer.typed(id);
      if (gap.controller.text == text) continue;
      gap.controller.value = TextEditingValue(
        text: text,
        selection: TextSelection.collapsed(offset: text.length),
      );
    }
  }

  void _check() {
    if (!_answer.isAnswering || !_answer.isComplete) return;
    // The verdict comes up where the keyboard is.
    FocusScope.of(context).unfocus();
    final correct = _answer.check();
    widget.onChecked(correct: correct, helped: _answer.usedHint);
  }

  void _tryAgain() => _typedGaps[_answer.tryAgain()]?.focus.requestFocus();

  /// Enter goes to the next empty gap, or checks when there is none.
  void _onSubmitted(String gapId) {
    if (_answer.isComplete) return _check();
    final ids = _typedGaps.keys.toList();
    final after = ids.indexOf(gapId) + 1;
    final next = [
      ...ids.skip(after),
      ...ids.take(after),
    ].firstWhere((id) => _answer.typed(id).trim().isEmpty, orElse: () => gapId);
    _typedGaps[next]!.focus.requestFocus();
  }

  void _insert(String id, String key) {
    final controller = _typedGaps[id]!.controller;
    final value = controller.value;
    final at = value.selection.isValid
        ? value.selection
        : TextSelection.collapsed(offset: value.text.length);
    controller.value = TextEditingValue(
      text: value.text.replaceRange(at.start, at.end, key),
      selection: TextSelection.collapsed(offset: at.start + key.length),
    );
    _answer.type(id, controller.text);
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: _answer,
    builder: (context, _) {
      final puzzle = widget.card.puzzle;
      final hint = _answer.hintMessage;
      final focused = _focused.lastOrNull?.gap;
      return QuestionFrame(
        bottom: puzzle.pieces.isEmpty ? null : PieceBank(answer: _answer),
        bar: _answer.isAnswering
            ? Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (focused != null)
                    CodeKeys(
                      language: puzzle.language,
                      onKey: (key) => _insert(focused, key),
                    ),
                  CheckBar(
                    onCheck: _answer.isComplete ? _check : null,
                    hint: _answer.hintsLeft == 0
                        ? null
                        : OutlinedButton.icon(
                            onPressed: _answer.hint,
                            icon: const Icon(LucideIcons.lightbulb),
                            label: Text(
                              _answer.hintsLeft == 1 ? 'Show answer' : 'Hint',
                            ),
                          ),
                  ),
                ],
              )
            : _verdict(context),
        children: [
          if (widget.card.title.isNotEmpty) QuestionTitle(widget.card.title),
          PuzzleCode(
            answer: _answer,
            typedGaps: _typedGaps,
            onSubmitted: _onSubmitted,
            onFocusChange: _onFocusChange,
          ),
          // Keyed by its text, so each new hint comes into view.
          if (hint != null) _HintNote(hint, key: ValueKey(hint)),
        ],
      );
    },
  );

  Widget _verdict(BuildContext context) {
    final isRight = _answer.status == PuzzleStatus.right;
    final gaps = widget.card.puzzle.gaps.length;
    final style = Theme.of(
      context,
    ).textTheme.bodyMedium?.copyWith(color: context.studio.ink2);
    final explanation = widget.card.puzzle.explanation;
    return VerdictBar(
      isRight: isRight,
      title: isRight
          ? 'Correct'
          : gaps == 1
          ? 'Not quite'
          : 'Not quite: ${_answer.rightGaps} of $gaps right',
      detail: !isRight
          ? Text(
              gaps - _answer.rightGaps == 1
                  ? 'The marked gap needs another answer.'
                  : 'The marked gaps need another answer.',
              style: style,
            )
          : explanation.isEmpty
          ? null
          : CodeText(explanation, style: style),
      onNext: isRight ? widget.onContinue : _tryAgain,
      onAskForum: widget.onAskForum,
    );
  }
}

/// What a hint said. It scrolls into view, because the keyboard can leave
/// little room for it.
class _HintNote extends StatefulWidget {
  const _HintNote(this.text, {super.key});

  final String text;

  @override
  State<_HintNote> createState() => _HintNoteState();
}

class _HintNoteState extends State<_HintNote> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      Scrollable.ensureVisible(
        context,
        duration: const Duration(milliseconds: 200),
        alignmentPolicy: ScrollPositionAlignmentPolicy.keepVisibleAtEnd,
      );
    });
  }

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    liveRegion: true,
    child: Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: context.studio.cardDecoration(
        radius: 14,
        borderColor: context.studio.line2,
      ),
      child: Text(
        widget.text,
        style: Theme.of(
          context,
        ).textTheme.bodyMedium?.copyWith(color: context.studio.ink2),
      ),
    ),
  );
}
