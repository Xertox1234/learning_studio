import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/practice/services/play_sounds.dart';

import '../../support/phones.dart';
import 'support/fake_session_page.dart';
import 'support/practice_fixtures.dart';
import 'support/practice_pump.dart';

final _page = find.byKey(const Key('session-page')).hitTestable();

void main() {
  late FakeSessionPages pages;

  setUpAll(loadAppFonts);
  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    pages = FakeSessionPages();
  });

  /// Long enough for a page to slide in. A turning circle never settles.
  Future<void> settle(WidgetTester tester) async {
    for (var i = 0; i < 10; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
  }

  Future<void> start(
    WidgetTester tester, [
    String card = 'Three quick jobs',
  ]) async {
    await tester.ensureVisible(find.text(card));
    await tester.tap(find.text(card));
    await settle(tester);
  }

  /// The session, open in its page.
  Future<FakeSessionPage> open(WidgetTester tester, FakePlayApi api) async {
    await pumpPractice(tester, api, pages: pages);
    await start(tester);
    pages.last.say('ready');
    await settle(tester);
    return pages.last;
  }

  List<(int, int)> sent(FakePlayApi api) => [
    for (final report in api.reports) (report.solved, report.firstTime),
  ];

  testWidgets('the session is sent once the page is ready', (tester) async {
    tester.platformDispatcher.textScaleFactorTestValue = 1.5;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    tester.view.viewPadding = FakeViewPadding(
      top: 62 * tester.view.devicePixelRatio,
      bottom: 34 * tester.view.devicePixelRatio,
    );
    addTearDown(tester.view.resetViewPadding);
    final api = FakePlayApi(
      starts: [sessionStartJson(solved: 1, firstTime: 1)],
    );
    await pumpPractice(tester, api, pages: pages);
    await start(tester);
    // Until then a dark page stands before it, and can be closed.
    expect(pages.last.opened, isEmpty);
    expect(_page, findsNothing);
    expect(find.byTooltip('Close practice'), findsOneWidget);
    pages.last.say('ready');
    await settle(tester);
    expect(_page, findsOneWidget);
    expect(pages.last.opened, [
      {
        'version': 1,
        'session': sessionJson,
        'solved': 1,
        'firstTime': 1,
        'sound': true,
        'textScale': 1.5,
        'insets': {'top': 62.0, 'bottom': 34.0},
      },
    ]);
    // The sign-in of the fake is "jwt".
    expect(jsonEncode(pages.last.opened), isNot(contains('jwt')));
  });

  testWidgets('a session is upright, and the rest of the app as it was', (
    tester,
  ) async {
    final asked = <Object?>[];
    final messenger = tester.binding.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'SystemChrome.setPreferredOrientations') {
        asked.add(call.arguments);
      }
      return null;
    });
    addTearDown(
      () => messenger.setMockMethodCallHandler(SystemChannels.platform, null),
    );
    final page = await open(tester, FakePlayApi(starts: [sessionStartJson()]));
    expect(asked, [
      ['DeviceOrientation.portraitUp'],
    ]);
    page.say('close');
    await tester.pumpAndSettle();
    expect(asked.last, isEmpty);
  });

  testWidgets('each part is saved, and the end page follows', (tester) async {
    final api = FakePlayApi(starts: [sessionStartJson()]);
    final page = await open(tester, api);
    page.part(1, 1);
    page.part(2, 1);
    page.part(3, 2);
    await settle(tester);
    expect(sent(api), [(1, 1), (2, 1), (3, 2)]);
    // The last words are still to come.
    expect(find.text('Two of three first time'), findsNothing);
    page.say('finished', {'firstTime': 2});
    await tester.pumpAndSettle();
    expect(find.text('Two of three first time'), findsOneWidget);
    expect(find.text('6 free rounds left'), findsOneWidget);
    for (final choice in ['Another round', 'Quick puzzles', 'Done']) {
      expect(find.text(choice), findsOneWidget);
    }
    expect(page.isDisposed, isTrue);
    expect(sent(api), hasLength(3));
    // Alto hears nothing of it.
    expect(api.answers, isEmpty);
    await tapText(tester, 'Done');
    expect(find.byType(NavigationBar), findsOneWidget);
  });

  testWidgets('all three first time', (tester) async {
    final api = FakePlayApi(
      starts: [sessionStartJson(solved: 2, firstTime: 2)],
    );
    final page = await open(tester, api);
    page.part(3, 3);
    page.say('finished', {'firstTime': 3});
    await tester.pumpAndSettle();
    expect(find.text('All three first time'), findsOneWidget);
  });

  testWidgets('closed on the last words, it is finished', (tester) async {
    final api = FakePlayApi(starts: [sessionStartJson()]);
    final page = await open(tester, api);
    page.part(3, 3);
    page.say('close');
    await tester.pumpAndSettle();
    expect(find.text('All three first time'), findsOneWidget);
    expect(sent(api), [(3, 3)]);
  });

  testWidgets('the end waits for the save, and comes once', (tester) async {
    final api = FakePlayApi(starts: [sessionStartJson()])
      ..reportGate = Completer();
    final page = await open(tester, api);
    page.part(3, 3);
    page.say('finished', {'firstTime': 3});
    page.say('close');
    await settle(tester);
    expect(find.bySemanticsLabel('Saving your round'), findsOneWidget);
    api.reportGate!.complete();
    await tester.pumpAndSettle();
    expect(find.text('All three first time'), findsOneWidget);
    expect(sent(api), [(3, 3)]);
  });

  testWidgets('closed halfway: back to the tab, nothing finished', (
    tester,
  ) async {
    final api = FakePlayApi(starts: [sessionStartJson()]);
    final page = await open(tester, api);
    page.part(1, 1);
    page.say('close');
    await tester.pumpAndSettle();
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(sent(api), [(1, 1)]);
    expect(api.overviewGets, 2);
    expect(page.isDisposed, isTrue);
  });

  testWidgets('the tenth asks to subscribe', (tester) async {
    final api = FakePlayApi(starts: [sessionStartJson(left: 1)])..leftAfter = 0;
    final page = await open(tester, api);
    page.part(3, 3);
    page.say('finished', {'firstTime': 3});
    await tester.pumpAndSettle();
    expect(find.text('That was your tenth free round'), findsOneWidget);
  });

  testWidgets('another round is another session, in a page of its own', (
    tester,
  ) async {
    final api = FakePlayApi(
      starts: [
        sessionStartJson(),
        sessionStartJson(id: 'session-2'),
      ],
    );
    final page = await open(tester, api);
    page.part(3, 3);
    page.say('finished', {'firstTime': 3});
    await tester.pumpAndSettle();
    await start(tester, 'Another round');
    expect(pages.made, hasLength(2));
    pages.last.say('ready');
    await settle(tester);
    expect(pages.last.opened.single['solved'], 0);
    pages.last.part(1, 0);
    expect(api.reports.last, (round: 'session-2', solved: 1, firstTime: 0));
  });

  testWidgets('puzzles of a subject, then a session: of no subject', (
    tester,
  ) async {
    final puzzles = startJson(cards: easyCards(1));
    (puzzles['round'] as Map<String, dynamic>)['subject'] = '4';
    final api = FakePlayApi(starts: [puzzles, sessionStartJson()]);
    await pumpPractice(tester, api, pages: pages);
    await tapText(tester, 'Lists');
    await tapText(tester, 'Quick puzzles');
    await tapText(tester, 'Right');
    await tapText(tester, 'Check');
    await tapText(tester, 'Continue');
    await start(tester);
    expect(api.started.last, {'activity': 'session', 'subject': 'mix'});
    expect(pages.made, hasLength(1));
  });

  Future<void> expectFailed(WidgetTester tester) async {
    await settle(tester);
    expect(find.text('This could not be opened'), findsOneWidget);
    expect(find.text('Try again'), findsOneWidget);
    expect(find.text('Close'), findsOneWidget);
    expect(_page, findsNothing);
  }

  testWidgets('no answer for 15 seconds: try again, or close', (tester) async {
    final api = FakePlayApi(starts: [sessionStartJson()]);
    await pumpPractice(tester, api, pages: pages);
    await start(tester);
    await tester.pump(const Duration(seconds: 13));
    expect(find.text('This could not be opened'), findsNothing);
    await tester.pump(const Duration(seconds: 2));
    await expectFailed(tester);
    expect(pages.last.isDisposed, isTrue);
    await tapText(tester, 'Close');
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(api.reports, isEmpty);
  });

  testWidgets('a page that fails goes on where it was', (tester) async {
    final api = FakePlayApi(starts: [sessionStartJson()]);
    final page = await open(tester, api);
    page.part(1, 1);
    page.say('failed');
    await expectFailed(tester);
    await tester.tap(find.text('Try again'));
    await settle(tester);
    expect(pages.made, hasLength(2));
    pages.last.say('ready');
    await settle(tester);
    expect(_page, findsOneWidget);
    expect(pages.last.opened.single['solved'], 1);
    expect(pages.last.opened.single['firstTime'], 1);
    // It has answered: nothing is waiting to fail.
    await tester.pump(const Duration(seconds: 20));
    expect(find.text('This could not be opened'), findsNothing);
  });

  testWidgets('failing after the last part is a finished round', (
    tester,
  ) async {
    final api = FakePlayApi(starts: [sessionStartJson()]);
    final page = await open(tester, api);
    page.part(3, 2);
    page.say('failed');
    await tester.pumpAndSettle();
    expect(find.text('Two of three first time'), findsOneWidget);
  });

  testWidgets('a message that makes no sense changes nothing', (tester) async {
    final api = FakePlayApi(
      starts: [sessionStartJson(solved: 1, firstTime: 1)],
    );
    final page = await open(tester, api);
    page.part(1, 1); // said before
    page.part(9, 9);
    page.part(2, 3);
    page.part(-1, 0);
    await settle(tester);
    expect(api.reports, isEmpty);
    expect(_page, findsOneWidget);
  });

  testWidgets('leaving the app pauses it', (tester) async {
    final page = await open(tester, FakePlayApi(starts: [sessionStartJson()]));
    expect(page.pauses, 0);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    expect(page.pauses, greaterThan(0));
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
  });

  testWidgets('the sound choice is kept, apart from the puzzle sounds', (
    tester,
  ) async {
    final api = FakePlayApi(
      starts: [
        sessionStartJson(),
        sessionStartJson(id: 'session-2'),
      ],
    );
    final page = await open(tester, api);
    page.say('sound', {'on': false});
    await settle(tester);
    expect(await const FlutterSecureStorage().read(key: soundSettingKey), null);
    page.say('close');
    await tester.pumpAndSettle();
    await start(tester);
    pages.last.say('ready');
    await settle(tester);
    expect(pages.last.opened.single['sound'], isFalse);
  });

  testWidgets('"Finish this one first" stays long enough to read', (
    tester,
  ) async {
    final api = FakePlayApi(starts: [sessionStartJson(finishFirst: true)]);
    await pumpPractice(tester, api, pages: pages);
    await tester.ensureVisible(find.text('Quick puzzles'));
    await tester.tap(find.text('Quick puzzles'));
    await settle(tester);
    pages.last.say('ready');
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('Finish this one first'), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
    expect(find.text('Finish this one first'), findsNothing);
    expect(_page, findsOneWidget);
  });

  for (final phone in testPhones) {
    testWidgets('fits and is accessible: ${phoneName(phone)}', (tester) async {
      usePhone(tester, phone);
      final api = FakePlayApi(starts: [sessionStartJson(finishFirst: true)]);
      await pumpPractice(tester, api, pages: pages);
      await start(tester);
      expect(tester.takeException(), isNull);
      await expectAccessible(tester);
      pages.last.say('failed');
      await expectFailed(tester);
      expect(tester.takeException(), isNull);
      await expectAccessible(tester);
    });
  }
}
