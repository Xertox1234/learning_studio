import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/core/routing/app_router.dart';
import 'package:learning_studio_mobile/services/api_service.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../support/phones.dart';
import 'support/practice_fixtures.dart';
import 'support/practice_pump.dart';

void main() {
  setUpAll(loadAppFonts);
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  Future<void> answer(WidgetTester tester, {int times = 1}) async {
    for (var i = 0; i < times; i++) {
      await tapText(tester, 'Right');
      await tapText(tester, 'Check');
      await tapText(tester, 'Continue');
    }
  }

  Future<void> open(WidgetTester tester, FakePlayApi api) async {
    await pumpPractice(tester, api);
    await tapText(tester, 'Quick puzzles');
  }

  testWidgets('five of five, each saved as it is solved', (tester) async {
    final api = FakePlayApi(starts: [startJson()]);
    await open(tester, api);
    expect(find.text('1 of 5'), findsOneWidget);
    await answer(tester, times: 5);
    expect(find.text('All five first time'), findsOneWidget);
    expect(find.text('6 free rounds left'), findsOneWidget);
    expect(
      [for (final sent in api.reports) (sent.solved, sent.firstTime)],
      [(1, 1), (2, 2), (3, 3), (4, 4), (5, 5)],
    );
    // Alto hears nothing of it.
    expect(api.answers, isEmpty);
    await tapText(tester, 'Done');
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(api.overviewGets, 2);
  });

  testWidgets('goes on where it was left', (tester) async {
    final api = FakePlayApi(starts: [startJson(solved: 2, firstTime: 1)]);
    await open(tester, api);
    expect(find.text('3 of 5'), findsOneWidget);
    expect(find.text('Question 3'), findsOneWidget);
    await answer(tester, times: 3);
    expect(find.text('Four of five first time'), findsOneWidget);
    expect(find.text('6 free rounds left'), findsOneWidget);
  });

  testWidgets('a wrong answer can be tried again, but is not first time', (
    tester,
  ) async {
    final api = FakePlayApi(starts: [startJson(cards: easyCards(2))]);
    await open(tester, api);
    await tapText(tester, 'Wrong');
    await tapText(tester, 'Check');
    expect(api.reports, isEmpty);
    await tapText(tester, 'Try again');
    await answer(tester, times: 2);
    expect(find.text('One of two first time'), findsOneWidget);
  });

  testWidgets('with a hint it is not first time', (tester) async {
    final api = FakePlayApi(
      starts: [
        startJson(cards: [tapCard, ...easyCards(1)]),
      ],
    );
    await open(tester, api);
    await tapOn(tester, find.byIcon(LucideIcons.lightbulb));
    await tapPieces(tester, ['<li>', 'Games', '</li>', '</ul>']);
    await tapText(tester, 'Check');
    await tapText(tester, 'Continue');
    await answer(tester);
    expect(find.text('One of two first time'), findsOneWidget);
  });

  testWidgets('puzzles this app cannot show are passed over', (tester) async {
    const unreadable = {
      'id': '9',
      'type': 'hologram',
      'skill': '',
      'value': <String, dynamic>{},
    };
    final cards = easyCards(3);
    final api = FakePlayApi(
      starts: [
        startJson(
          cards: [unreadable, cards[0], unreadable, cards[1], unreadable],
        ),
        startJson(id: 'none', cards: [unreadable]),
      ],
    );
    await open(tester, api);
    expect(find.text('2 of 5'), findsOneWidget);
    await answer(tester, times: 2);
    expect(find.text('Two of five first time'), findsOneWidget);
    expect(
      [for (final sent in api.reports) (sent.solved, sent.firstTime)],
      [(3, 1), (5, 2)],
    );
    // Nothing but such a puzzle: it is over at once, not stuck.
    await tapText(tester, 'Another round');
    expect(find.text('Another round'), findsOneWidget);
    expect(api.reports.last, (round: 'none', solved: 1, firstTime: 0));
  });

  testWidgets('closing halfway asks nothing, and the tab asks again', (
    tester,
  ) async {
    final api = FakePlayApi(starts: [startJson()]);
    await open(tester, api);
    await answer(tester);
    await tapOn(tester, find.byTooltip('Close practice'));
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(api.overviewGets, 2);
  });

  testWidgets('"Finish this one first" stays until the first answer', (
    tester,
  ) async {
    final api = FakePlayApi(starts: [startJson(finishFirst: true)]);
    await open(tester, api);
    expect(find.text('Finish this one first'), findsOneWidget);
    await tapText(tester, 'Right');
    await tapText(tester, 'Check');
    expect(find.text('Finish this one first'), findsNothing);
  });

  testWidgets('the tenth asks to subscribe', (tester) async {
    final api = FakePlayApi(starts: [startJson(left: 1, cards: easyCards(1))])
      ..leftAfter = 0;
    await open(tester, api);
    await answer(tester);
    expect(find.text('That was your tenth free round'), findsOneWidget);
    expect(
      find.text('The practice Alto picks for you is still free.'),
      findsOneWidget,
    );
    await tapText(tester, 'Back to Practice');
    expect(find.byType(NavigationBar), findsOneWidget);
  });

  testWidgets('a subscriber sees no count at the end', (tester) async {
    final api = FakePlayApi(
      starts: [startJson(left: null, cards: easyCards(2))],
    )..leftAfter = null;
    await open(tester, api);
    await answer(tester, times: 2);
    expect(find.text('All two first time'), findsOneWidget);
    expect(find.textContaining('free round'), findsNothing);
  });

  testWidgets('a finish that cannot be sent still ends the round', (
    tester,
  ) async {
    final api = FakePlayApi(starts: [startJson(cards: easyCards(1))])
      ..reportErrors.add(ApiException('No', connectivity: true));
    await open(tester, api);
    await answer(tester);
    expect(find.text('6 free rounds left'), findsOneWidget);
    // Lets the retry go out before the test ends.
    await tester.pump(const Duration(seconds: 3));
    expect(api.reports, hasLength(2));
  });

  testWidgets('another round is of the same subject, and starts afresh', (
    tester,
  ) async {
    final api = FakePlayApi(
      starts: [
        startJson(cards: easyCards(1)),
        ApiException('No internet connection.', connectivity: true),
        startJson(id: 'round-2', cards: easyCards(2)),
      ],
    );
    await open(tester, api);
    await answer(tester);
    await tapText(tester, 'Another round');
    expect(find.text('No internet connection.'), findsOneWidget);
    await tapText(tester, 'Another round');
    expect(find.text('1 of 2'), findsOneWidget);
    expect(api.started.last, {'activity': 'puzzles', 'subject': 'mix'});
    await answer(tester, times: 2);
    expect(find.text('All two first time'), findsOneWidget);
  });

  testWidgets('the address alone opens the tab', (tester) async {
    final router = await pumpPractice(tester, FakePlayApi());
    router.go(AppRoutes.practiceRound);
    await tester.pumpAndSettle();
    expect(find.byType(NavigationBar), findsOneWidget);
  });

  testWidgets('the plans open the website', (tester) async {
    final api = FakePlayApi(
      starts: [
        {'free_rounds_left': 0, 'finish_first': false, 'round': null},
      ],
    );
    await open(tester, api);
    final messenger = tester.binding.defaultBinaryMessenger;
    final sent = <String>[];
    messenger.allMessagesHandler = (channel, handler, message) {
      if (channel.contains('url_launcher')) {
        sent.add(latin1.decode(message!.buffer.asUint8List()));
        return Future.value(); // no browser in a test
      }
      return handler?.call(message);
    };
    addTearDown(() => messenger.allMessagesHandler = null);
    await tapText(tester, 'See the plans');
    expect(sent.single, contains('http://fake.local/subscribe'));
    expect(find.text("Couldn't open the page"), findsOneWidget);
  });
}
