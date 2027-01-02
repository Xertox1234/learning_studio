import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/shared/widgets/page_column.dart';

import '../../support/phones.dart';

const _ground = Color(0xFF101828);
const _page = Key('page');

/// What the page inside the column is told about the screen.
late MediaQueryData _told;

/// A page with something typed into it.
class _Typed extends StatefulWidget {
  const _Typed();

  @override
  State<_Typed> createState() => _TypedState();
}

class _TypedState extends State<_Typed> {
  final _text = TextEditingController();

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    _told = MediaQuery.of(context);
    return Scaffold(
      key: _page,
      body: TextField(controller: _text),
    );
  }
}

Future<void> _pump(WidgetTester tester, {Widget? bar}) => tester.pumpWidget(
  MaterialApp(
    theme: ThemeData(scaffoldBackgroundColor: _ground),
    home: bar ?? const PageColumn(child: _Typed()),
  ),
);

/// The safe edges of the screen, in the screen's own points.
void _edges(WidgetTester tester, {double left = 0, double right = 0}) {
  tester.view.viewPadding = FakeViewPadding(left: left, right: right);
  tester.view.padding = FakeViewPadding(left: left, right: right);
  addTearDown(tester.view.resetViewPadding);
  addTearDown(tester.view.resetPadding);
}

void main() {
  for (final phone in testPhones) {
    testWidgets('a phone keeps its whole width: ${phoneName(phone)}', (
      tester,
    ) async {
      usePhone(tester, phone);
      _edges(tester, left: 8, right: 8);
      await _pump(tester);
      expect(
        tester.getRect(find.byKey(_page)),
        Rect.fromLTWH(0, 0, phone.width, 852),
      );
      expect(_told.size, Size(phone.width, 852));
      expect(_told.padding.left, 8);
      expect(_told.viewPadding.right, 8);
    });
  }

  for (final screen in wideScreens) {
    testWidgets('a wide screen has the page in the middle: '
        '${screenName(screen)}', (tester) async {
      useScreen(tester, screen);
      await _pump(tester);
      final beside = (screen.width - widestPage) / 2;
      expect(
        tester.getRect(find.byKey(_page)),
        Rect.fromLTWH(beside, 0, widestPage, screen.height),
      );
      // The page lays itself out for the column, not for the screen.
      expect(_told.size, Size(widestPage, screen.height));
      // And the ground runs on to both edges.
      final ground = find.descendant(
        of: find.byType(PageColumn),
        matching: find.byType(ColoredBox),
      );
      expect(tester.getSize(ground.first), screen);
      expect(tester.widget<ColoredBox>(ground.first).color, _ground);
    });
  }

  testWidgets('beside a notch the column is not moved in twice', (
    tester,
  ) async {
    // A phone on its side: the column is 126 in from each edge, past the 59
    // that the notch takes.
    useScreen(tester, const Size(852, 393));
    _edges(tester, left: 59, right: 59);
    await _pump(tester);
    expect(_told.padding.left, 0);
    expect(_told.padding.right, 0);
    expect(_told.viewPadding.left, 0);
  });

  testWidgets('a column that reaches into the safe edge keeps the rest of '
      'it', (tester) async {
    // 10 beside the column, and 30 to keep clear of.
    useScreen(tester, const Size(620, 800));
    _edges(tester, left: 30, right: 30);
    await _pump(tester);
    expect(_told.padding.left, 20);
    expect(_told.viewPadding.right, 20);
  });

  testWidgets('a phone that is turned keeps what was typed', (tester) async {
    usePhone(tester, testPhones.last);
    await _pump(tester);
    await tester.enterText(find.byType(TextField), 'half a post');
    final state = tester.state(find.byType(_Typed));
    for (final screen in [...wideScreens, const Size(393, 852)]) {
      tester.view.physicalSize = screen;
      await tester.pump();
      expect(find.text('half a post'), findsOneWidget);
      expect(tester.state(find.byType(_Typed)), same(state));
    }
  });

  testWidgets('a bar is as tall as its child, and its colour reaches both '
      'edges', (tester) async {
    const colour = Color(0xFF223344);
    useScreen(tester, const Size(1180, 820));
    await _pump(
      tester,
      bar: const Scaffold(
        bottomNavigationBar: PageColumn.bar(
          color: colour,
          child: SizedBox(key: _page, height: 64),
        ),
      ),
    );
    expect(
      tester.getRect(find.byKey(_page)),
      const Rect.fromLTWH(290, 756, widestPage, 64),
    );
    final band = find.descendant(
      of: find.byType(PageColumn),
      matching: find.byType(ColoredBox),
    );
    expect(tester.getRect(band.first), const Rect.fromLTWH(0, 756, 1180, 64));
    expect(tester.widget<ColoredBox>(band.first).color, colour);
  });
}
