import '../models/puzzle.dart';

/// Part of a line of code: text, or a gap.
sealed class CodePart {
  const CodePart();
}

class CodeWords extends CodePart {
  const CodeWords(this.text, {this.isTag = false});

  final String text;

  /// Part of an HTML tag, which has a colour of its own.
  final bool isTag;
}

class CodeGap extends CodePart {
  const CodeGap(this.gap);

  final PuzzleGap gap;
}

/// A line of code without the spaces it starts with.
typedef CodeLine = ({int indent, List<CodePart> parts});

/// Splits a puzzle's code into lines, and each line into text and gaps.
List<CodeLine> codeLines(Puzzle puzzle) {
  final gaps = {for (final gap in puzzle.gaps) '{{${gap.id}}}': gap};
  final placeholder = RegExp(gaps.keys.map(RegExp.escape).join('|'));
  return [
    for (final line in puzzle.template.split('\n'))
      (
        indent: line.length - line.trimLeft().length,
        parts: _parts(
          line.trimLeft(),
          placeholder,
          gaps,
          isHtml: puzzle.language == 'html',
        ),
      ),
  ];
}

List<CodePart> _parts(
  String line,
  RegExp placeholder,
  Map<String, PuzzleGap> gaps, {
  required bool isHtml,
}) {
  final parts = <CodePart>[];
  // A gap can stand inside a tag, as in `<img alt="{{BLANK_1}}">`, so what
  // comes after it goes on with the tag.
  var inTag = false;
  void addWords(String text) {
    if (!isHtml) {
      if (text.isNotEmpty) parts.add(CodeWords(text));
      return;
    }
    var start = 0;
    void add(int end) {
      if (end > start) {
        parts.add(CodeWords(text.substring(start, end), isTag: inTag));
      }
      start = end;
    }

    for (var i = 0; i < text.length; i++) {
      if (text[i] == '<') {
        add(i);
        inTag = true;
      } else if (text[i] == '>' && inTag) {
        add(i + 1);
        inTag = false;
      }
    }
    add(text.length);
  }

  var from = 0;
  for (final match in placeholder.allMatches(line)) {
    addWords(line.substring(from, match.start));
    parts.add(CodeGap(gaps[match[0]]!));
    from = match.end;
  }
  addWords(line.substring(from));
  return parts;
}
