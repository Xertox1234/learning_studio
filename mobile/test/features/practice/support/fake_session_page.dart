import 'dart:async';
import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:learning_studio_mobile/features/practice/services/session_page.dart';

/// The pages a test's screen asked for, one after another.
class FakeSessionPages {
  final List<FakeSessionPage> made = [];

  FakeSessionPage get last => made.last;

  SessionPage make() {
    final page = FakeSessionPage();
    made.add(page);
    return page;
  }
}

/// A page of the site that says what a test tells it to.
class FakeSessionPage implements SessionPage {
  final _messages = StreamController<PageMessage>.broadcast(sync: true);
  final List<Map<String, dynamic>> opened = [];
  int pauses = 0;
  bool isDisposed = false;

  /// Says [type] as the real page does, in JSON.
  void say(String type, [Map<String, Object?> more = const {}]) {
    final message = PageMessage.read(
      jsonEncode({'version': 1, 'type': type, ...more}),
    );
    if (message != null) _messages.add(message);
  }

  void part(int solved, int firstTime) =>
      say('part', {'solved': solved, 'firstTime': firstTime});

  @override
  Stream<PageMessage> get messages => _messages.stream;

  @override
  void open(Map<String, dynamic> opening) => opened.add(opening);

  @override
  void pause() => pauses++;

  @override
  Widget get view =>
      const ColoredBox(key: Key('session-page'), color: Color(0xFF071530));

  @override
  void dispose() => isDisposed = true;
}
