import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/practice/services/session_page.dart';

import 'support/practice_fixtures.dart';

void main() {
  PageMessage? read(Object? message) => PageMessage.read(jsonEncode(message));

  test('the page is on the site the app talks to', () {
    for (final (api, page) in [
      (
        'http://localhost:8000/api/v1',
        'http://localhost:8000/practice-session/',
      ),
      (
        'https://studio.example/api/v1/',
        'https://studio.example/practice-session/',
      ),
    ]) {
      expect(sessionAddress(api), Uri.parse(page));
    }
  });

  test('every message of the page', () {
    expect(read({'version': 1, 'type': 'ready'}), isA<PageReady>());
    expect(read({'version': 1, 'type': 'close'}), isA<PageClosed>());
    expect(read({'version': 1, 'type': 'failed'}), isA<PageFailed>());
    final part = read({
      'version': 1,
      'type': 'part',
      'solved': 2,
      'firstTime': 1,
    });
    expect(
      part,
      isA<PagePart>()
          .having((part) => part.solved, 'solved', 2)
          .having((part) => part.firstTime, 'firstTime', 1),
    );
    expect(
      read({'version': 1, 'type': 'finished', 'firstTime': 3}),
      isA<PageFinished>().having((end) => end.firstTime, 'firstTime', 3),
    );
    expect(
      read({'version': 1, 'type': 'sound', 'on': false}),
      isA<PageSound>().having((sound) => sound.on, 'on', isFalse),
    );
  });

  test('a message it cannot read is ignored', () {
    expect(PageMessage.read('ready'), isNull);
    expect(PageMessage.read(''), isNull);
    for (final message in [
      null,
      7,
      <dynamic>[],
      {'type': 'ready'},
      {'version': 2, 'type': 'ready'},
      {'version': 1, 'type': 'dance'},
      {'version': 1, 'type': 'part', 'solved': '2', 'firstTime': 1},
      {'version': 1, 'type': 'part', 'solved': 2},
      {'version': 1, 'type': 'finished'},
      {'version': 1, 'type': 'sound', 'on': 'yes'},
    ]) {
      expect(read(message), isNull, reason: '$message');
    }
  });

  test('the session goes in as JSON, whatever is in its words', () {
    final opening = {'version': 1, 'session': sessionJson};
    final code = openingCode(opening);
    const before = 'window.practiceSession.open(';
    expect(code, startsWith(before));
    expect(code, endsWith(')'));
    expect(jsonDecode(code.substring(before.length, code.length - 1)), opening);
  });

  group('where it may go', () {
    final page = Uri.parse('http://fake.local/practice-session/');
    bool may(String url, {bool main = true}) =>
        mayLoad(page, url, isMainFrame: main);

    test('its own address, and nowhere else', () {
      expect(may('$page'), isTrue);
      for (final other in [
        'http://fake.local/',
        'http://fake.local/practice-session/?next=1',
        'http://evil.example/practice-session/',
        'https://fake.local/practice-session/',
        'about:blank',
        'about:srcdoc',
        'javascript:alert(1)',
        'tel:123',
        '',
        'http://[',
      ]) {
        expect(may(other), isFalse, reason: other);
      }
    });

    test("the frame with the learner's page is written, never fetched", () {
      expect(may('about:srcdoc', main: false), isTrue);
      expect(may('about:blank', main: false), isTrue);
      expect(may('$page', main: false), isFalse);
      expect(may('http://fake.local/menu.html', main: false), isFalse);
    });
  });

  test('only the page itself failing is a failure', () {
    final page = Uri.parse('http://fake.local/practice-session/');
    expect(isPage(page, 'http://fake.local/practice-session/'), isTrue);
    expect(isPage(page, 'http://fake.local/media/alto-1.mp3'), isFalse);
    expect(isPage(page, null), isFalse);
  });
}
