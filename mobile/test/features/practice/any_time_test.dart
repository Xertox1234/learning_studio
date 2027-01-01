import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/practice/screens/round_screen.dart';
import 'package:learning_studio_mobile/services/api_service.dart';

import '../../support/phones.dart';
import 'support/practice_fixtures.dart';
import 'support/practice_pump.dart';

final _offline = ApiException('No internet connection.', connectivity: true);

void main() {
  setUpAll(loadAppFonts);
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  bool isChosen(WidgetTester tester, String subject) => tester
      .widget<ChoiceChip>(find.widgetWithText(ChoiceChip, subject))
      .selected;

  testWidgets('nothing due: there is always something to play', (tester) async {
    await pumpPractice(tester, FakePlayApi());
    expect(
      find.text(
        "You're up to date. Alto will bring skills back when it's time.",
      ),
      findsOneWidget,
    );
    expect(find.text('Any time'), findsOneWidget);
    expect(find.text('7 free rounds left'), findsOneWidget);
    expect(find.bySemanticsLabel('7 of 10 free rounds left'), findsOneWidget);
    for (final subject in ['Mix', 'Text', 'Lists', 'Links', 'Pictures']) {
      expect(find.widgetWithText(ChoiceChip, subject), findsOneWidget);
    }
    expect(isChosen(tester, 'Mix'), isTrue);
    expect(find.text('Quick puzzles'), findsOneWidget);
    expect(find.text('Five to tap. About 2 minutes.'), findsOneWidget);
    expect(find.text('Three quick jobs'), findsOneWidget);
    expect(find.text('With the tutors. About 2 minutes.'), findsOneWidget);
    // Jobs first; the subjects belong to the puzzles, under them.
    double top(String text) => tester.getTopLeft(find.text(text)).dy;
    expect(top('Three quick jobs'), lessThan(top('Quick puzzles')));
    expect(top('Quick puzzles'), lessThan(top('Lists')));
  });

  testWidgets('no lesson finished yet', (tester) async {
    await pumpPractice(
      tester,
      FakePlayApi(overviews: [playJson(hasFinishedLesson: false)]),
    );
    expect(
      find.text(
        'Finish a lesson on the website and Alto will pick practice for you.',
      ),
      findsOneWidget,
    );
  });

  testWidgets('a subscriber sees no count', (tester) async {
    await pumpPractice(tester, FakePlayApi(overviews: [playJson(left: null)]));
    expect(find.text('Quick puzzles'), findsOneWidget);
    expect(find.textContaining('free round'), findsNothing);
    expect(find.bySemanticsLabel(RegExp('of 10')), findsNothing);
  });

  testWidgets('one left', (tester) async {
    await pumpPractice(tester, FakePlayApi(overviews: [playJson(left: 1)]));
    expect(find.text('1 free round left'), findsOneWidget);
  });

  testWidgets('no session in use: no such card', (tester) async {
    await pumpPractice(
      tester,
      FakePlayApi(overviews: [playJson(sessions: false)]),
    );
    expect(find.text('Three quick jobs'), findsNothing);
    expect(find.text('Quick puzzles'), findsOneWidget);
  });

  testWidgets('sessions and no subject: the jobs stand alone', (tester) async {
    await pumpPractice(
      tester,
      FakePlayApi(overviews: [playJson(subjects: const [])]),
    );
    expect(find.text('Any time'), findsOneWidget);
    expect(find.text('7 free rounds left'), findsOneWidget);
    expect(find.text('Three quick jobs'), findsOneWidget);
    expect(find.text('Quick puzzles'), findsNothing);
    expect(find.byType(ChoiceChip), findsNothing);
  });

  testWidgets('a session is asked for without the chosen subject', (
    tester,
  ) async {
    final api = FakePlayApi(starts: [sessionStartJson()]);
    await pumpPractice(tester, api);
    await tapText(tester, 'Lists');
    await tester.ensureVisible(find.text('Three quick jobs'));
    await tester.tap(find.text('Three quick jobs'));
    await tester.pump();
    expect(api.started, [
      {'activity': 'session', 'subject': 'mix'},
    ]);
  });

  testWidgets('a subject without puzzles cannot start any', (tester) async {
    final api = FakePlayApi(
      overviews: [
        playJson(
          subjects: [
            {'id': 'mix', 'title': 'Mix', 'puzzles': false},
          ],
        ),
      ],
    );
    await pumpPractice(tester, api);
    await tapText(tester, 'Quick puzzles');
    expect(api.started, isEmpty);
    expect(find.text('None for Mix yet'), findsOneWidget);
  });

  testWidgets('nothing to play: no such part', (tester) async {
    await pumpPractice(
      tester,
      FakePlayApi(overviews: [playJson(sessions: false, subjects: const [])]),
    );
    expect(find.text('Any time'), findsNothing);
    expect(find.textContaining('free rounds left'), findsNothing);
  });

  testWidgets("Alto's set cannot load: puzzles still start", (tester) async {
    final api = FakePlayApi(sets: [_offline], starts: [startJson()]);
    await pumpPractice(tester, api);
    expect(find.text('No internet connection.'), findsOneWidget);
    await tapText(tester, 'Quick puzzles');
    expect(find.text('Question 1'), findsOneWidget);
  });

  testWidgets("the subjects cannot load: Alto's set still starts", (
    tester,
  ) async {
    final api = FakePlayApi(
      sets: [
        practiceJson([quizCard]),
      ],
      overviews: [_offline, playJson()],
    );
    await pumpPractice(tester, api);
    expect(find.text('Puzzles and jobs could not be loaded'), findsOneWidget);
    await tapText(tester, 'Try again');
    expect(find.text('Quick puzzles'), findsOneWidget);
    await tapText(tester, 'Start');
    expect(find.text('What does the page show?'), findsOneWidget);
  });

  testWidgets('neither can load: one message, and one Try again for both', (
    tester,
  ) async {
    final api = FakePlayApi(
      sets: [
        _offline,
        practiceJson([quizCard]),
      ],
      overviews: [_offline, playJson()],
    );
    await pumpPractice(tester, api);
    expect(find.text('No internet connection.'), findsOneWidget);
    await tapText(tester, 'Try again');
    expect(find.text('Alto picked one for you'), findsOneWidget);
    expect(find.text('Quick puzzles'), findsOneWidget);
  });

  testWidgets('the subject stays chosen, and is what is started', (
    tester,
  ) async {
    final api = FakePlayApi(starts: [startJson()]);
    await pumpPractice(tester, api);
    await tapText(tester, 'Lists');
    await tapText(tester, 'Forum');
    await tapText(tester, 'Practice');
    expect(isChosen(tester, 'Lists'), isTrue);
    await tapText(tester, 'Quick puzzles');
    expect(api.started, [
      {'activity': 'puzzles', 'subject': '4'},
    ]);
  });

  testWidgets('two fast taps start one round', (tester) async {
    final api = FakePlayApi(starts: [startJson()])..startGate = Completer();
    await pumpPractice(tester, api);
    await tester.ensureVisible(find.text('Quick puzzles'));
    await tester.tap(find.text('Quick puzzles'));
    await tester.pump();
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    await tester.tap(find.text('Quick puzzles'), warnIfMissed: false);
    await tester.pump();
    api.startGate!.complete();
    await tester.pumpAndSettle();
    expect(api.started, hasLength(1));
    expect(find.byType(RoundScreen), findsOneWidget);
    await tapOn(tester, find.byTooltip('Close practice'));
    expect(find.byType(NavigationBar), findsOneWidget);
  });

  testWidgets('a start that fails says why, and can be tried again', (
    tester,
  ) async {
    final api = FakePlayApi(starts: [_offline, startJson()]);
    await pumpPractice(tester, api);
    await tapText(tester, 'Quick puzzles');
    expect(find.text('No internet connection.'), findsOneWidget);
    await tapText(tester, 'Quick puzzles');
    expect(find.text('Question 1'), findsOneWidget);
  });

  testWidgets('nothing to play after all: the tab asks again', (tester) async {
    final api = FakePlayApi(
      starts: [
        {'free_rounds_left': 7, 'finish_first': false, 'round': null},
      ],
    );
    await pumpPractice(tester, api);
    await tapText(tester, 'Quick puzzles');
    expect(find.byType(RoundScreen), findsNothing);
    expect(api.overviewGets, 2);
  });

  testWidgets('none left: a tap asks to subscribe', (tester) async {
    final api = FakePlayApi(
      overviews: [playJson(left: 0)],
      starts: [
        {'free_rounds_left': 0, 'finish_first': false, 'round': null},
      ],
    );
    await pumpPractice(tester, api);
    expect(find.text('No free rounds left'), findsOneWidget);
    await tapText(tester, 'Quick puzzles');
    expect(find.text("You've played your ten free rounds"), findsOneWidget);
    expect(
      find.text(
        'Subscribe to keep playing puzzles and quick jobs whenever you like.',
      ),
      findsOneWidget,
    );
    expect(find.text('See the plans'), findsOneWidget);
    expect(
      find.text('The practice Alto picks for you is still free.'),
      findsOneWidget,
    );
    await tapText(tester, 'Back to Practice');
    expect(find.byType(NavigationBar), findsOneWidget);
  });

  testWidgets('coming back to the app asks the server again', (tester) async {
    final api = FakePlayApi(
      overviews: [playJson(left: 0), playJson(left: null)],
    );
    await pumpPractice(tester, api);
    expect(find.text('No free rounds left'), findsOneWidget);
    for (final state in [
      AppLifecycleState.inactive,
      AppLifecycleState.hidden,
      AppLifecycleState.paused,
      AppLifecycleState.hidden,
      AppLifecycleState.inactive,
      AppLifecycleState.resumed,
    ]) {
      tester.binding.handleAppLifecycleStateChanged(state);
    }
    await tester.pumpAndSettle();
    expect(find.text('No free rounds left'), findsNothing);
  });

  for (final phone in testPhones) {
    testWidgets('fits and is accessible: ${phoneName(phone)}', (tester) async {
      usePhone(tester, phone);
      final api = FakePlayApi(
        overviews: [playJson(left: 1)],
        starts: [
          startJson(left: 1, finishFirst: true, cards: easyCards(1)),
          startJson(id: 'last', left: 1, cards: easyCards(1)),
        ],
      )..leftAfter = 1;
      Future<void> look() async {
        expect(tester.takeException(), isNull);
        await expectAccessible(tester);
      }

      await pumpPractice(tester, api);
      await look();
      await tapText(tester, 'Lists');
      await look();
      await tapText(tester, 'Quick puzzles');
      await look();
      Future<void> answer() async {
        await tapText(tester, 'Right');
        await tapText(tester, 'Check');
        await tapText(tester, 'Continue');
      }

      await answer();
      expect(find.text('Another round'), findsOneWidget);
      await look();
      api.leftAfter = 0;
      await tapText(tester, 'Another round');
      await answer();
      expect(find.text('That was your tenth free round'), findsOneWidget);
      await look();
    });
  }
}
