import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

/// Hands out the assets' own names, where the real one copies them to a folder.
class _NamesOnly extends AudioCache {
  @override
  Future<String> loadPath(String fileName) async => fileName;
}

/// The phone's side of the sound package. As on Android it plays, and never
/// says that a short sound has ended. Returns the calls it gets.
/// [onContext] hears of each audio session that is asked for, and [onVolume] of
/// each volume.
List<String> fakePhoneSounds(
  WidgetTester tester, {
  void Function(String category)? onContext,
  void Function(double volume)? onVolume,
}) {
  final cache = AudioCache.instance;
  AudioCache.instance = _NamesOnly();
  addTearDown(() => AudioCache.instance = cache);
  const channel = MethodChannel('xyz.luan/audioplayers');
  const global = MethodChannel('xyz.luan/audioplayers.global');
  final messenger = tester.binding.defaultBinaryMessenger;
  final calls = <String>[];
  final events = <String, MockStreamHandlerEventSink>{};
  void hear(MethodCall call) {
    if (call.method != 'setAudioContext') return;
    final category = (call.arguments as Map)['category'] as String?;
    onContext?.call(category ?? 'none');
  }

  messenger.setMockMethodCallHandler(global, (call) async {
    hear(call);
    return null;
  });
  messenger.setMockStreamHandler(
    const EventChannel('xyz.luan/audioplayers.global/events'),
    MockStreamHandler.inline(onListen: (_, _) {}),
  );
  messenger.setMockMethodCallHandler(channel, (call) async {
    calls.add(call.method);
    if (call.method == 'setVolume') {
      onVolume?.call((call.arguments as Map)['volume'] as double);
    }
    hear(call);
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
