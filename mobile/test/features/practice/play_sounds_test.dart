import 'dart:io';
import 'dart:typed_data';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/practice/services/play_sounds.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../support/phones.dart';
import 'support/practice_fixtures.dart';
import 'support/practice_pump.dart';

const _light = 'HapticFeedbackType.lightImpact';
const _medium = 'HapticFeedbackType.mediumImpact';

/// Hands out the assets' own names, where the real one copies them to a folder.
class _NamesOnly extends AudioCache {
  @override
  Future<String> loadPath(String fileName) async => fileName;
}

/// The phone's side of the sound package as it is on Android: it plays, and
/// never says that a short sound has ended. Returns the calls it gets.
List<String> _fakeAndroidSounds(WidgetTester tester) {
  const channel = MethodChannel('xyz.luan/audioplayers');
  const global = MethodChannel('xyz.luan/audioplayers.global');
  final messenger = tester.binding.defaultBinaryMessenger;
  final calls = <String>[];
  final events = <String, MockStreamHandlerEventSink>{};
  messenger.setMockMethodCallHandler(global, (_) async => null);
  messenger.setMockStreamHandler(
    const EventChannel('xyz.luan/audioplayers.global/events'),
    MockStreamHandler.inline(onListen: (_, _) {}),
  );
  messenger.setMockMethodCallHandler(channel, (call) async {
    calls.add(
      call.method == 'setVolume'
          ? 'setVolume ${(call.arguments as Map)['volume']}'
          : call.method,
    );
    final id = (call.arguments as Map)['playerId'] as String;
    if (call.method == 'create') {
      messenger.setMockStreamHandler(
        EventChannel('xyz.luan/audioplayers/events/$id'),
        MockStreamHandler.inline(
          onListen: (_, sink) {
            events[id] = sink;
          },
        ),
      );
    } else if (call.method == 'setSourceUrl') {
      events[id]!.success({'event': 'audio.onPrepared', 'value': true});
    }
    return null;
  });
  addTearDown(() {
    messenger.setMockMethodCallHandler(channel, null);
    messenger.setMockMethodCallHandler(global, null);
  });
  return calls;
}

void main() {
  late FakeSoundPlayer sounds;
  late List<Object?> vibrations;

  setUpAll(loadAppFonts);
  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    sounds = FakeSoundPlayer();
    vibrations = [];
    final messenger =
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'HapticFeedback.vibrate') {
        vibrations.add(call.arguments);
      }
      return null;
    });
    addTearDown(
      () => messenger.setMockMethodCallHandler(SystemChannels.platform, null),
    );
  });

  Future<void> open(
    WidgetTester tester,
    List<Map<String, dynamic>> cards,
  ) async {
    await pumpPractice(
      tester,
      FakePlayApi(starts: [startJson(cards: cards)]),
      sounds: sounds,
    );
    await tapText(tester, 'Quick puzzles');
  }

  /// What was played and how the phone shook since the last time.
  void expectEffects(List<PlaySound> played, List<String> shook) {
    expect(sounds.played, played);
    expect(vibrations, shook);
    sounds.played.clear();
    vibrations.clear();
  }

  testWidgets('choosing, not quite, right, and the end of the round', (
    tester,
  ) async {
    await open(tester, easyCards(2));
    expectEffects([], []);
    await tapText(tester, 'Wrong');
    expectEffects([PlaySound.tick], [_light]);
    await tapText(tester, 'Check');
    expectEffects([PlaySound.wrong], [_light, _light]);
    await tapText(tester, 'Try again');
    await tapText(tester, 'Right');
    expectEffects([PlaySound.tick], [_light]);
    await tapText(tester, 'Check');
    expectEffects([PlaySound.right], [_medium]);
    await tapText(tester, 'Continue');
    await tapText(tester, 'Right');
    expectEffects([PlaySound.tick], [_light]);
    // The last one is the end of the round, and not also "right".
    await tapText(tester, 'Check');
    expectEffects([PlaySound.done], [_medium]);
    await tapText(tester, 'Continue');
    expectEffects([], []);
  });

  testWidgets('a piece lands, and is taken out', (tester) async {
    await open(tester, [tapCard, ...easyCards(1)]);
    await tapPieces(tester, ['<li>']);
    expectEffects([PlaySound.tick, PlaySound.place], [_light]);
    await tapOn(tester, find.bySemanticsLabel(RegExp('place 1 of .*<li>')));
    expectEffects([PlaySound.lift], []);
  });

  testWidgets('switched off it is silent, still vibrates, and is remembered', (
    tester,
  ) async {
    await open(tester, easyCards(2));
    await tapOn(tester, find.byTooltip('Turn sound effects off'));
    await tapText(tester, 'Right');
    await tapText(tester, 'Check');
    expectEffects([], [_light, _medium]);
    expect(
      await const FlutterSecureStorage().read(key: soundSettingKey),
      'off',
    );
    await tapOn(tester, find.byTooltip('Turn sound effects on'));
    await tapText(tester, 'Continue');
    await tapText(tester, 'Right');
    expectEffects([PlaySound.tick], [_light]);
  });

  testWidgets('starts silent on a phone where it was switched off', (
    tester,
  ) async {
    FlutterSecureStorage.setMockInitialValues({soundSettingKey: 'off'});
    await open(tester, easyCards(1));
    expect(find.byIcon(LucideIcons.volumeX), findsOneWidget);
    await tapText(tester, 'Right');
    expectEffects([], [_light]);
  });

  testWidgets("sounds in Alto's practice too", (tester) async {
    await pumpPractice(
      tester,
      FakePracticeApi([
        practiceJson([tapCard]),
      ]),
      sounds: sounds,
    );
    await tapText(tester, 'Start');
    await tapPieces(tester, ['<li>']);
    expectEffects([PlaySound.tick, PlaySound.place], [_light]);
  });

  testWidgets('a player that fails stops nothing', (tester) async {
    sounds.isBroken = true;
    await open(tester, easyCards(1));
    await tapText(tester, 'Right');
    await tapText(tester, 'Check');
    await tapText(tester, 'Continue');
    expect(find.text('Done'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a sound that never says it has ended leaves no work behind', (
    tester,
  ) async {
    final cache = AudioCache.instance;
    AudioCache.instance = _NamesOnly();
    addTearDown(() => AudioCache.instance = cache);
    final calls = _fakeAndroidSounds(tester);
    final container = ProviderContainer();
    var played = false;
    container
        .read(soundPlayerProvider)
        .play(PlaySound.tick)
        .then((_) => played = true);
    for (var i = 0; i < 20; i++) {
      await tester.pump(const Duration(milliseconds: 16));
    }
    expect(played, isTrue);
    expect(calls, contains('resume'));
    // The level the owner chose on a real phone.
    expect(calls, contains('setVolume 0.35'));
    expect(calls, isNot(contains('getCurrentPosition')));
    expect(tester.binding.hasScheduledFrame, isFalse);
    container.dispose();
    await tester.pump(const Duration(seconds: 1));
  });

  test('every sound is in the app, short and not too loud', () {
    for (final sound in PlaySound.values) {
      final bytes = File('assets/${sound.asset}').readAsBytesSync();
      final data = ByteData.sublistView(bytes);
      final perSecond = data.getUint32(28, Endian.little);
      final longest = sound == PlaySound.done ? 1.5 : 1.0;
      expect(
        (bytes.length - 44) / perSecond,
        lessThan(longest),
        reason: '$sound',
      );
      var peak = 0;
      for (var at = 44; at + 1 < bytes.length; at += 2) {
        final level = data.getInt16(at, Endian.little).abs();
        if (level > peak) peak = level;
      }
      // -6 dBFS is half of full scale.
      expect(peak, inInclusiveRange(1000, 16423), reason: '$sound');
    }
  });
}
