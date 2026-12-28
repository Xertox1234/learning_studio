import 'dart:async';

import 'package:fake_async/fake_async.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/practice/services/practice_service.dart';
import 'package:learning_studio_mobile/services/api_service.dart';

import 'support/practice_fixtures.dart';

void main() {
  void save(PracticeAnswers answers) =>
      answers.save(setId: 'set', question: 11, correct: true, helped: false);

  test('sends the first try as the server expects it', () {
    fakeAsync((async) {
      final api = FakePracticeApi([]);
      save(PracticeAnswers(api, viewer: () => '1'));
      async.elapse(const Duration(minutes: 5));
      expect(api.answers, [
        {'set_id': 'set', 'question': 11, 'correct': true, 'helped': false},
      ]);
    });
  });

  test('tries again after 2, 15 and 60 seconds, then stops', () {
    fakeAsync((async) {
      final api = FakePracticeApi([])
        ..saveErrors.addAll([
          for (var i = 0; i < 9; i++) ApiException('No', connectivity: true),
        ]);
      save(PracticeAnswers(api, viewer: () => '1'));
      async.elapse(const Duration(seconds: 1));
      expect(api.answers, hasLength(1));
      async.elapse(const Duration(seconds: 2));
      expect(api.answers, hasLength(2));
      async.elapse(const Duration(seconds: 15));
      expect(api.answers, hasLength(3));
      async.elapse(const Duration(seconds: 60));
      expect(api.answers, hasLength(4));
      async.elapse(const Duration(minutes: 10));
      expect(api.answers, hasLength(4));
    });
  });

  test('does not repeat what the server refused, but does after a 429', () {
    fakeAsync((async) {
      for (final (status, sent) in [(404, 1), (429, 2)]) {
        final api = FakePracticeApi([])
          ..saveErrors.add(ApiException('No', statusCode: status));
        save(PracticeAnswers(api, viewer: () => '1'));
        async.elapse(const Duration(minutes: 5));
        expect(api.answers, hasLength(sent), reason: '$status');
      }
    });
  });

  test("never saves one member's answer under another's account", () {
    fakeAsync((async) {
      String? viewer = '1';
      final api = FakePracticeApi([])..saveErrors.add(ApiException('No'));
      save(PracticeAnswers(api, viewer: () => viewer));
      async.elapse(const Duration(seconds: 1));
      viewer = '2';
      async.elapse(const Duration(minutes: 5));
      expect(api.answers, hasLength(1));
    });
  });

  test('settle sends a failed save again at once, and waits for it', () {
    fakeAsync((async) {
      final api = FakePracticeApi([])
        ..saveErrors.add(ApiException('No', statusCode: 503));
      final answers = PracticeAnswers(api, viewer: () => '1');
      save(answers);
      async.flushMicrotasks();
      expect(api.answers, hasLength(1));
      api.saveGate = Completer();
      var settled = false;
      unawaited(answers.settle().then((_) => settled = true));
      async.flushMicrotasks();
      expect(api.answers, hasLength(2));
      expect(settled, isFalse);
      api.saveGate!.complete();
      async.flushMicrotasks();
      expect(settled, isTrue);
      async.elapse(const Duration(minutes: 5));
      expect(api.answers, hasLength(2));
    });
  });

  test('settle waits for a save, but not for ever', () {
    fakeAsync((async) {
      final api = FakePracticeApi([])..saveGate = Completer();
      final answers = PracticeAnswers(api, viewer: () => '1');
      save(answers);
      var settled = false;
      unawaited(answers.settle().then((_) => settled = true));
      async.elapse(const Duration(seconds: 4));
      expect(settled, isFalse);
      async.elapse(const Duration(seconds: 2));
      expect(settled, isTrue);
    });
  });
}
