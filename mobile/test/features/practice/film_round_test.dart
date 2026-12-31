import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/practice/services/play_sounds.dart';
import 'package:learning_studio_mobile/features/practice/widgets/answer_option.dart';

import '../../support/phones.dart';
import 'support/fake_film.dart';
import 'support/practice_fixtures.dart';
import 'support/practice_pump.dart';

const _vtt = '''
WEBVTT

00:00:01.000 --> 00:00:03.000
Look at this, and at
that beside it.
''';

/// Lesson 27's own answers, the longest there are.
final _longFilm = {
  ...filmJson,
  'question': 'Which code ties the caption “The old tree” to its picture?',
  'options': [
    '<figure><img src="tree.jpg" alt="A round tree">'
        '<figcaption>The old tree</figcaption></figure>',
    '<figure><img src="tree.jpg" alt="A round tree"></figure>'
        '<figcaption>The old tree</figcaption>',
    '<figure><img src="tree.jpg" alt="The old tree">'
        '<figcaption></figcaption></figure>',
  ],
  'correct': 0,
  'wrong_hint': 'Think back to how you gave Alto’s soup its caption.',
};

void main() {
  late List<FakeFilm> films;
  late FakeSoundPlayer sounds;

  setUpAll(loadAppFonts);
  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    films = [];
    sounds = FakeSoundPlayer();
  });

  /// Opens the tab and starts a film.
  Future<void> open(
    WidgetTester tester,
    FakePlayApi api, {
    FakeFilm Function()? film,
  }) async {
    await pumpPractice(
      tester,
      api,
      sounds: sounds,
      film: () {
        films.add(film?.call() ?? FakeFilm(moves: true));
        return films.last;
      },
    );
    await tapText(tester, 'Watch and answer');
  }

  FakePlayApi api() => FakePlayApi(starts: [filmStartJson()]);

  Future<void> goTo(WidgetTester tester, double seconds) async {
    films.last.at = Duration(milliseconds: (seconds * 1000).round());
    await tester.pump(const Duration(milliseconds: 60));
    await tester.pumpAndSettle();
  }

  /// The right answer stands for a moment before the film goes on.
  Future<void> moment(WidgetTester tester) async {
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
  }

  List<(int, int)> sent(FakePlayApi api) => [
    for (final report in api.reports) (report.solved, report.firstTime),
  ];

  void setAppState(WidgetTester tester, List<AppLifecycleState> states) {
    for (final state in states) {
      tester.binding.handleAppLifecycleStateChanged(state);
    }
  }

  testWidgets('right at once: "Got it"', (tester) async {
    final server = api();
    await open(tester, server);
    // It plays on the tap that opened it.
    expect(films.single.isPlaying, isTrue);
    expect(find.text('Which tag?'), findsNothing);
    await goTo(tester, 12.5);
    expect(films.single.isPlaying, isFalse);
    expect(find.text('Which tag?'), findsOneWidget);
    expect(find.text('Skip to the question'), findsNothing);
    await tapText(tester, 'ol');
    expect(sounds.played, [PlaySound.right]);
    expect(find.bySemanticsLabel('ol, right'), findsOneWidget);
    expect(server.reports, isEmpty);
    await moment(tester);
    // Counted from the ending on.
    expect(films.single.isPlaying, isTrue);
    expect(sent(server), [(1, 1)]);
    expect(find.text('Got it'), findsNothing);
    await goTo(tester, 20);
    expect(find.text('Got it'), findsOneWidget);
    expect(find.text('6 free rounds left'), findsOneWidget);
    expect(sent(server), [(1, 1)]);
    expect(sounds.played, [PlaySound.right, PlaySound.done]);
    await tapText(tester, 'Done');
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(server.overviewGets, 2);
  });

  testWidgets('wrong, with its hint, then right: "Got there"', (tester) async {
    final server = api();
    await open(tester, server);
    await tapText(tester, 'Skip to the question');
    await tapText(tester, 'ul');
    expect(sounds.played, [PlaySound.wrong]);
    expect(find.bySemanticsLabel('ul, not right'), findsOneWidget);
    expect(find.text('Not quite'), findsOneWidget);
    expect(find.text('Look at the dots.'), findsOneWidget);
    // The same one again does nothing.
    await tapText(tester, 'ul');
    expect(sounds.played, [PlaySound.wrong]);
    await tapText(tester, 'ol');
    await moment(tester);
    await goTo(tester, 20);
    expect(find.text('Got there'), findsOneWidget);
    expect(sent(server), [(1, 0)]);
  });

  testWidgets('"Just show me": "Now you know"', (tester) async {
    final server = api();
    await open(tester, server);
    await goTo(tester, 12.5);
    await tapText(tester, 'Just show me');
    expect(films.single.isPlaying, isTrue);
    await goTo(tester, 20);
    expect(find.text('Now you know'), findsOneWidget);
    expect(sent(server), [(1, 0)]);
  });

  testWidgets('a second tap in that moment changes nothing', (tester) async {
    final server = api();
    await open(tester, server);
    await goTo(tester, 12.5);
    await tapText(tester, 'ol');
    await tapText(tester, 'ul');
    await tapText(tester, 'Just show me');
    await moment(tester);
    await goTo(tester, 20);
    expect(find.text('Got it'), findsOneWidget);
    expect(sent(server), [(1, 1)]);
  });

  testWidgets('closed before the question is answered: nothing is sent', (
    tester,
  ) async {
    final server = api();
    await open(tester, server);
    await goTo(tester, 12.5);
    await tapOn(tester, find.byTooltip('Close practice'));
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(server.reports, isEmpty);
    expect(films.single.isDisposed, isTrue);
  });

  testWidgets('a wide film has no bars above and below it', (tester) async {
    usePhone(tester, (width: 393.0, scale: 1.0), height: 852);
    await open(tester, api());
    final box = tester.getSize(find.byKey(const Key('film-box')));
    expect(box.width, 393);
    expect(box.height, moreOrLessEquals(393 * 9 / 16, epsilon: 0.5));
  });

  testWidgets('on its side: the code in the corner shows, and the question '
      'is as high as the screen', (tester) async {
    usePhone(tester, (width: 852.0, scale: 1.0), height: 393);
    await open(tester, api());
    // The films have their code window at the bottom right.
    final skip = find.widgetWithText(FilledButton, 'Skip to the question');
    expect(tester.getRect(skip).right, lessThan(852 / 2));
    await goTo(tester, 12.5);
    final panel = tester.getRect(find.byKey(const Key('film-panel')));
    expect((panel.top, panel.bottom), (0, 393));
  });

  testWidgets('pause and play', (tester) async {
    await open(tester, api());
    await tapOn(tester, find.byTooltip('Pause'));
    expect(films.single.isPlaying, isFalse);
    expect(find.text('Skip to the question'), findsOneWidget);
    await tapOn(tester, find.byTooltip('Play'));
    expect(films.single.isPlaying, isTrue);
    await goTo(tester, 12.5);
    // Nothing leaves the question but an answer.
    expect(find.byTooltip('Play'), findsNothing);
    expect(find.byTooltip('Pause'), findsNothing);
  });

  testWidgets('a film that cannot be played can be tried again', (
    tester,
  ) async {
    final server = api();
    await open(
      tester,
      server,
      film: () => FakeFilm(
        moves: true,
        openError: films.isEmpty ? Exception('offline') : null,
      ),
    );
    expect(find.text('The film could not be played'), findsOneWidget);
    await tapText(tester, 'Try again');
    expect(films.last.isPlaying, isTrue);
    films.last.change(() => films.last.hasError = true);
    await tester.pumpAndSettle();
    await tapText(tester, 'Close');
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(server.reports, isEmpty);
  });

  testWidgets('a round without its film can only be closed', (tester) async {
    await open(tester, FakePlayApi(starts: [filmStartJson(film: null)]));
    expect(find.text('The film could not be played'), findsOneWidget);
    expect(find.text('Try again'), findsNothing);
    await tapText(tester, 'Close');
    expect(find.byType(NavigationBar), findsOneWidget);
  });

  testWidgets('with less motion it waits for Play', (tester) async {
    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(disableAnimations: true);
    addTearDown(tester.platformDispatcher.clearAllTestValues);
    await open(tester, api());
    expect(films.single.isPlaying, isFalse);
    await tapText(tester, 'Play');
    expect(films.single.isPlaying, isTrue);
    expect(find.text('Play'), findsNothing);
  });

  group('captions', () {
    const channel = MethodChannel('learning_studio/captions');

    void phoneSays(WidgetTester tester, bool? isOn) {
      final messenger = tester.binding.defaultBinaryMessenger;
      messenger.setMockMethodCallHandler(channel, (call) async {
        expect(call.method, 'enabled');
        return isOn ?? (throw PlatformException(code: 'no'));
      });
      addTearDown(() => messenger.setMockMethodCallHandler(channel, null));
    }

    FakeFilm film() => FakeFilm(moves: true, captionText: () async => _vtt);
    final words = find.text('Look at this, and at that beside it.');

    testWidgets('are on for a phone that asks for them', (tester) async {
      phoneSays(tester, true);
      await open(tester, api(), film: film);
      await goTo(tester, 1.5);
      expect(words, findsOneWidget);
      await tapOn(tester, find.byTooltip('Turn captions off'));
      expect(words, findsNothing);
    });

    testWidgets('are off at first, and the choice lasts', (tester) async {
      phoneSays(tester, null);
      final server = FakePlayApi(
        starts: [
          filmStartJson(),
          filmStartJson(id: 'film-2'),
        ],
      );
      await open(tester, server, film: film);
      await goTo(tester, 1.5);
      expect(words, findsNothing);
      await tapOn(tester, find.byTooltip('Turn captions on'));
      expect(words, findsOneWidget);
      phoneSays(tester, false);
      await tapText(tester, 'Skip to the question');
      expect(words, findsNothing);
      await tapText(tester, 'Just show me');
      await goTo(tester, 20);
      await tapText(tester, 'Another round');
      expect(films, hasLength(2));
      expect(films.last.isPlaying, isTrue);
      await goTo(tester, 1.5);
      expect(words, findsOneWidget);
    });
  });

  group('another app in front', () {
    const away = [
      AppLifecycleState.inactive,
      AppLifecycleState.hidden,
      AppLifecycleState.paused,
    ];
    const back = [
      AppLifecycleState.hidden,
      AppLifecycleState.inactive,
      AppLifecycleState.resumed,
    ];

    testWidgets('pauses the film, which stays paused', (tester) async {
      await open(tester, api());
      // A call shows first as "inactive".
      setAppState(tester, [AppLifecycleState.inactive]);
      await tester.pump(const Duration(milliseconds: 60));
      expect(films.single.isPlaying, isFalse);
      setAppState(tester, [...away.skip(1), ...back]);
      await tester.pumpAndSettle();
      expect(films.single.isPlaying, isFalse);
      await tapOn(tester, find.byTooltip('Play'));
      expect(films.single.isPlaying, isTrue);
    });

    testWidgets('just after the right answer: the ending waits', (
      tester,
    ) async {
      final server = api();
      await open(tester, server);
      await goTo(tester, 12.5);
      await tapText(tester, 'ol');
      setAppState(tester, away);
      await tester.pump(const Duration(seconds: 1));
      setAppState(tester, back);
      await tester.pumpAndSettle();
      expect(films.single.isPlaying, isFalse);
      expect(sent(server), [(1, 1)]);
      await tapOn(tester, find.byTooltip('Play'));
      expect(films.single.isPlaying, isTrue);
    });
  });

  testWidgets('the question is read out when the film stops', (tester) async {
    final said = <Object?>[];
    tester.binding.defaultBinaryMessenger.setMockDecodedMessageHandler<Object?>(
      SystemChannels.accessibility,
      (message) async {
        final event = message! as Map;
        said.add(
          event['type'] == 'announce'
              ? (event['data'] as Map)['message']
              : event['type'],
        );
        return null;
      },
    );
    addTearDown(
      () => tester.binding.defaultBinaryMessenger
          .setMockDecodedMessageHandler<Object?>(
            SystemChannels.accessibility,
            null,
          ),
    );
    final handle = tester.ensureSemantics();
    await open(tester, api());
    await goTo(tester, 12.5);
    expect(said, containsAllInOrder(['Which tag?', 'focus']));
    handle.dispose();
  });

  testWidgets('"Finish this one first"', (tester) async {
    await open(tester, FakePlayApi(starts: [filmStartJson(finishFirst: true)]));
    expect(find.text('Finish this one first'), findsOneWidget);
    await goTo(tester, 12.5);
    expect(find.text('Finish this one first'), findsNothing);
  });

  testWidgets('puzzles after a film, and a film after puzzles', (tester) async {
    final server = FakePlayApi(
      starts: [
        filmStartJson(),
        startJson(cards: easyCards(1)),
        filmStartJson(id: 'film-2'),
      ],
    );
    await open(tester, server);
    await tapText(tester, 'Skip to the question');
    await tapText(tester, 'Just show me');
    await goTo(tester, 20);
    await tapText(tester, 'Quick puzzles');
    await tapText(tester, 'Right');
    await tapText(tester, 'Check');
    await tapText(tester, 'Continue');
    await tapText(tester, 'Watch a film');
    expect(films, hasLength(2));
    expect(films.last.isPlaying, isTrue);
    expect(server.started.last, {'activity': 'film', 'subject': 'mix'});
  });

  testWidgets('the tenth asks to subscribe', (tester) async {
    final server = FakePlayApi(starts: [filmStartJson(left: 1)])..leftAfter = 0;
    await open(tester, server);
    await tapText(tester, 'Skip to the question');
    await tapText(tester, 'Just show me');
    await goTo(tester, 20);
    expect(find.text('That was your tenth free round'), findsOneWidget);
  });

  for (final (shape, aspectRatio) in [('wide', 16 / 9), ('upright', 9 / 16)]) {
    for (final (name, phone, height) in [
      for (final phone in testPhones) (phoneName(phone), phone, 852.0),
      ('small and low, 2x text', (width: 320.0, scale: 2.0), 568.0),
      ('on its side', (width: 852.0, scale: 1.0), 393.0),
      ('on its side, 2x text', (width: 852.0, scale: 2.0), 393.0),
    ]) {
      testWidgets('$shape film fits and is accessible: $name', (tester) async {
        usePhone(tester, phone, height: height);
        Future<void> look() async {
          expect(tester.takeException(), isNull);
          // Tap targets are measured where they show, so what is half scrolled
          // away would be too low.
          final isTall = phone.width < height;
          if (isTall) usePhone(tester, phone, height: 2400);
          await tester.pumpAndSettle();
          await expectAccessible(tester);
          if (isTall) usePhone(tester, phone, height: height);
          await tester.pumpAndSettle();
        }

        await open(
          tester,
          FakePlayApi(
            starts: [filmStartJson(finishFirst: true, film: _longFilm)],
          ),
          film: () => FakeFilm(
            moves: true,
            aspectRatio: aspectRatio,
            captionText: () async => _vtt,
          ),
        );
        await tapOn(tester, find.byTooltip('Turn captions on'));
        await goTo(tester, 1.5);
        await look();
        await tapText(tester, 'Skip to the question');
        await look();
        // The film is still there to look back at.
        final question = tester.getRect(find.byKey(const Key('film-question')));
        if (aspectRatio > 1 && phone.width < height) {
          final box = tester.getRect(find.byKey(const Key('film-box')));
          expect(question.top, greaterThanOrEqualTo(box.bottom));
          expect(box.height, greaterThan(150));
        } else {
          expect(
            question.height * question.width,
            lessThanOrEqualTo(phone.width * height * 0.61),
          );
        }
        await tapOn(tester, find.byType(AnswerOption).last);
        expect(find.text('Not quite'), findsOneWidget);
        await look();
        await tapText(tester, 'Just show me');
        await look();
        await goTo(tester, 20);
        expect(find.text('Now you know'), findsOneWidget);
      });
    }
  }
}
