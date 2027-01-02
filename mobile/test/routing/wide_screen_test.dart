// The app on screens wider than a phone held upright, through its own router:
// every page is a column in the middle, and a session still fills the screen.
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/practice/practice_screen.dart';
import 'package:learning_studio_mobile/features/practice/widgets/question_view.dart';
import 'package:learning_studio_mobile/shared/widgets/page_column.dart';

import '../features/practice/support/fake_session_page.dart';
import '../features/practice/support/practice_fixtures.dart';
import '../features/practice/support/practice_pump.dart';
import '../support/phones.dart';

/// Long enough for a page to fade in. A turning circle never settles.
Future<void> _settle(WidgetTester tester) async {
  for (var i = 0; i < 10; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> _start(WidgetTester tester, String card) async {
  await tester.ensureVisible(find.text(card));
  await tester.pump();
  await tester.tap(find.text(card));
  await _settle(tester);
}

/// Where the column is on [screen].
Rect _column(Size screen, {double top = 0, double? bottom}) => Rect.fromLTRB(
  (screen.width - widestPage) / 2,
  top,
  (screen.width + widestPage) / 2,
  bottom ?? screen.height,
);

void main() {
  setUpAll(loadAppFonts);
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  for (final screen in wideScreens) {
    final name = screenName(screen);

    testWidgets('a tab and its bar are a column in the middle: $name', (
      tester,
    ) async {
      useScreen(tester, screen);
      await pumpPractice(tester, FakePlayApi());
      final bar = tester.getRect(find.byType(NavigationBar));
      expect(bar, _column(screen, top: bar.top));
      expect(
        tester.getRect(find.byType(PracticeScreen)),
        _column(screen, bottom: bar.top),
      );
      // The bar's colour runs on to both edges of the screen.
      final band = tester.getRect(
        find
            .ancestor(
              of: find.byType(NavigationBar),
              matching: find.byType(ColoredBox),
            )
            .first,
      );
      expect((band.left, band.right), (0, screen.width));
      expect(tester.takeException(), isNull);
    });

    testWidgets('a session fills the screen, and the pages around it do '
        'not: $name', (tester) async {
      useScreen(tester, screen);
      final pages = FakeSessionPages();
      await pumpPractice(
        tester,
        FakePlayApi(starts: [sessionStartJson()]),
        pages: pages,
      );
      await _start(tester, 'Three quick jobs');
      pages.last.say('ready');
      await _settle(tester);
      expect(
        tester.getRect(find.byKey(const Key('session-page'))),
        Offset.zero & screen,
      );
      pages.last.part(1, 1);
      pages.last.part(2, 2);
      pages.last.part(3, 3);
      pages.last.say('finished', {'firstTime': 3});
      await tester.pumpAndSettle();
      expect(find.text('All three first time'), findsOneWidget);
      expect(tester.getRect(find.byType(PracticePage)), _column(screen));
      expect(tester.takeException(), isNull);
    });

    testWidgets('a session that cannot be opened says so in the column: '
        '$name', (tester) async {
      useScreen(tester, screen);
      final pages = FakeSessionPages();
      await pumpPractice(
        tester,
        FakePlayApi(starts: [sessionStartJson()]),
        pages: pages,
      );
      await _start(tester, 'Three quick jobs');
      pages.last.say('failed');
      await tester.pumpAndSettle();
      expect(find.text('This could not be opened'), findsOneWidget);
      expect(tester.getRect(find.byType(PracticePage)), _column(screen));
    });

    testWidgets('a round of puzzles is in the column: $name', (tester) async {
      useScreen(tester, screen);
      await pumpPractice(tester, FakePlayApi(starts: [startJson()]));
      await _start(tester, 'Quick puzzles');
      expect(tester.getRect(find.byType(PracticePage)), _column(screen));
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('a phone held upright keeps its whole width', (tester) async {
    usePhone(tester, testPhones.last);
    await pumpPractice(tester, FakePlayApi());
    expect(tester.getSize(find.byType(NavigationBar)).width, 393);
    expect(tester.getSize(find.byType(PracticeScreen)).width, 393);
  });
}
