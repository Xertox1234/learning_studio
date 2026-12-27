import 'package:flutter/foundation.dart';

import 'puzzle.dart';

/// Whether a puzzle is being answered or has been checked.
enum PuzzleStatus { answering, right, wrong }

/// A learner's answer to one [Puzzle]: what is in its gaps, how it was marked
/// and which hints were used.
///
/// Marking follows `grade.ts` of the website, and the hints `hints.ts`. Two
/// things are the phone's own: a checked answer stays as it was until
/// [tryAgain], and taking out a piece leaves its place open instead of moving
/// the later ones along.
class PuzzleAnswer extends ChangeNotifier {
  PuzzleAnswer(this.puzzle) {
    for (final gap in puzzle.gaps) {
      switch (gap.answer) {
        case TypedAnswer():
          _typed[gap.id] = '';
        case PiecesAnswer(:final pieces):
          _placed[gap.id] = List.filled(pieces.length, null);
      }
    }
  }

  static const int maxHints = 3;

  final Puzzle puzzle;

  final Map<String, String> _typed = {};

  /// Piece ids by gap, null where a place is open.
  final Map<String, List<int?>> _placed = {};

  Map<String, bool> _marks = const {};
  String? _hintedGap;
  String? _hintMessage;
  int _hintsUsed = 0;

  String typed(String gapId) => _typed[gapId] ?? '';

  List<PuzzlePiece?> placed(String gapId) => [
    for (final id in _placed[gapId] ?? const <int?>[])
      id == null ? null : _piece(id),
  ];

  PuzzlePiece _piece(int id) => puzzle.pieces.firstWhere((p) => p.id == id);

  bool isPlaced(PuzzlePiece piece) =>
      _placed.values.any((ids) => ids.contains(piece.id));

  /// Whether the gap was right when last checked; null before a check.
  bool? mark(String gapId) => _marks[gapId];

  int get rightGaps => _marks.values.where((right) => right).length;

  PuzzleStatus get status => _marks.isEmpty
      ? PuzzleStatus.answering
      : _marks.values.every((right) => right)
      ? PuzzleStatus.right
      : PuzzleStatus.wrong;

  bool get isAnswering => status == PuzzleStatus.answering;

  /// The gap that the last hint was about, until the next change.
  String? get hintedGap => _hintedGap;

  /// What the last hint said, until the next check.
  String? get hintMessage => _hintMessage;

  int get hintsLeft => maxHints - _hintsUsed;
  bool get usedHint => _hintsUsed > 0;

  /// Every gap is filled, so it can be checked.
  bool get isComplete =>
      _typed.values.every((text) => text.trim().isNotEmpty) &&
      _placed.values.every((ids) => !ids.contains(null));

  /// Where the next piece goes: the first open place.
  ({String gap, int index})? get nextPlace {
    for (final MapEntry(key: gap, value: ids) in _placed.entries) {
      final index = ids.indexOf(null);
      if (index != -1) return (gap: gap, index: index);
    }
    return null;
  }

  void type(String gapId, String text) {
    if (!isAnswering || _typed[gapId] == text) return;
    _typed[gapId] = text;
    _changed();
  }

  void place(PuzzlePiece piece) {
    final next = nextPlace;
    if (!isAnswering || next == null || isPlaced(piece)) return;
    _placed[next.gap]![next.index] = piece.id;
    _changed();
  }

  void takeOut(String gapId, int index) {
    if (!isAnswering || _placed[gapId]?[index] == null) return;
    _placed[gapId]![index] = null;
    _changed();
  }

  /// Marks every gap, and says whether all are right.
  bool check() {
    _marks = {for (final gap in puzzle.gaps) gap.id: _isRight(gap)};
    _hintMessage = null;
    _changed();
    return status == PuzzleStatus.right;
  }

  /// After a wrong check: the pieces in wrong gaps go back, what was typed
  /// stays, and the answer can change again. Returns the first wrong gap.
  String? tryAgain() {
    if (status != PuzzleStatus.wrong) return null;
    final wrong = [
      for (final gap in puzzle.gaps)
        if (_marks[gap.id] == false) gap.id,
    ];
    for (final id in wrong) {
      final ids = _placed[id];
      ids?.fillRange(0, ids.length, null);
    }
    _marks = const {};
    _changed();
    return wrong.first;
  }

  /// Gives the next hint: first which gap to look at, then how its answer
  /// starts, then every answer.
  void hint() {
    if (!isAnswering || hintsLeft == 0) return;
    _hintsUsed++;
    final gap = puzzle.gaps.where((gap) => !_isRight(gap)).firstOrNull;
    _hintedGap = gap?.id;
    if (_hintsUsed == maxHints) {
      _fillAll();
      _hintedGap = null;
      _hintMessage = 'Every gap now holds the answer. Press Check.';
    } else if (gap == null) {
      _hintMessage = 'Everything looks right. Check it.';
    } else if (_hintsUsed == 1) {
      _hintMessage = switch (gap.answer) {
        PiecesAnswer(pieces: [_]) => 'The marked gap needs 1 piece.',
        PiecesAnswer(:final pieces) =>
          'The marked gap needs ${pieces.length} pieces.',
        TypedAnswer(accepted: [final answer, ...]) =>
          'The marked gap needs ${answer.length} '
              '${answer.length == 1 ? 'character' : 'characters'}.',
        TypedAnswer() => '',
      };
    } else {
      _fillStart(gap);
      _hintMessage = 'The marked gap: here is how it starts.';
    }
    notifyListeners();
  }

  void _changed() {
    _hintedGap = null;
    notifyListeners();
  }

  /// A typed answer is trimmed and must be the same as an accepted one, capital
  /// letters included. Pieces are compared by their text, so that two with the
  /// same text can stand in for each other.
  bool _isRight(PuzzleGap gap) => switch (gap.answer) {
    TypedAnswer(:final accepted) => accepted.contains(typed(gap.id).trim()),
    PiecesAnswer(:final pieces) => listEquals([
      for (final piece in placed(gap.id)) piece?.text,
    ], pieces),
  };

  void _fillStart(PuzzleGap gap) {
    switch (gap.answer) {
      case TypedAnswer(:final accepted):
        _typed[gap.id] = accepted.first.substring(0, 1);
      case PiecesAnswer(:final pieces):
        final ids = _placed[gap.id]!;
        final own = {...ids.nonNulls};
        ids.fillRange(0, ids.length, null);
        // One from the bank if there is one, else the gap's own, else one that
        // another gap holds.
        final candidates = puzzle.pieces.where((p) => p.text == pieces.first);
        final piece =
            candidates
                .where((p) => !isPlaced(p) && !own.contains(p.id))
                .firstOrNull ??
            candidates.where((p) => own.contains(p.id)).firstOrNull ??
            candidates.first;
        for (final other in _placed.values) {
          final at = other.indexOf(piece.id);
          if (at != -1) other[at] = null;
        }
        ids[0] = piece.id;
    }
  }

  void _fillAll() {
    final taken = <int>{};
    for (final gap in puzzle.gaps) {
      switch (gap.answer) {
        case TypedAnswer(:final accepted):
          _typed[gap.id] = accepted.first;
        case PiecesAnswer(:final pieces):
          _placed[gap.id] = [
            for (final text in pieces)
              puzzle.pieces
                  .firstWhere((p) => p.text == text && taken.add(p.id))
                  .id,
          ];
      }
    }
  }
}
