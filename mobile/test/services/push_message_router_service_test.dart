// Push-tap routing. These tests drive FCM's two entry points for a tap
// (`onMessageOpenedApp` and a faked `getInitialMessage()`), not a real tap in
// the notification tray, which needs a device.

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:firebase_messaging_platform_interface/firebase_messaging_platform_interface.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:learning_studio_mobile/core/routing/app_router.dart';
import 'package:learning_studio_mobile/features/forum/screens/forum_thread_screen.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_api.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_sync_store.dart';
import 'package:learning_studio_mobile/features/practice/practice_screen.dart';
import 'package:learning_studio_mobile/services/auth_service.dart';
import 'package:learning_studio_mobile/services/push_message_router_service.dart';

import '../features/forum/support/forum_test_support.dart';

/// What the forum sends for a reply. FCM values are always strings.
const _reply = RemoteMessage(
  data: {
    'topic_id': '42',
    'topic_title': 'Loops',
    'post_id': '7',
    'actor_name': 'Alex',
    'event': 'reply_added',
  },
);

Future<GoRouter> _pumpApp(WidgetTester tester) async {
  final container = ProviderContainer(
    overrides: [
      authServiceProvider.overrideWithValue(const AuthState()),
      forumApiProvider.overrideWithValue(
        FakeForumApi()..topicDetail = topicDetail(id: 42, title: 'Loops'),
      ),
      forumSyncStoreProvider.overrideWithValue(InMemoryForumSyncStore()),
    ],
  );
  addTearDown(container.dispose);
  final router = container.read(appRouterProvider);
  // The provider is autoDispose: without a listener it can go between pumps.
  container.listen(appRouterProvider, (_, _) {});
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: MaterialApp.router(routerConfig: router),
    ),
  );
  await tester.pump();
  return router;
}

Future<void> _settleTap(WidgetTester tester) async {
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 400));
}

/// Runs past the splash screen's timer and its own redirect. Several small
/// pumps, because one long pump does not rebuild the router between the
/// navigations that happen inside it.
Future<void> _passSplash(WidgetTester tester) async {
  for (var i = 0; i < 8; i++) {
    await tester.pump(const Duration(milliseconds: 500));
  }
}

ForumThreadScreen _openThread(WidgetTester tester) =>
    tester.widget<ForumThreadScreen>(find.byType(ForumThreadScreen));

void main() {
  testWidgets('a tap while the app runs opens the topic at the post', (
    tester,
  ) async {
    final router = await _pumpApp(tester);
    addTearDown(_Service(() => router).detach);

    FirebaseMessagingPlatform.onMessageOpenedApp.add(_reply);
    await _settleTap(tester);

    expect(_openThread(tester).topicId, 42);
    expect(_openThread(tester).highlightPostId, 7);
    await _passSplash(tester);
  });

  testWidgets('a tap that launches the app opens the topic, and the splash '
      'screen does not take it away', (tester) async {
    final router = await _pumpApp(tester);
    addTearDown(_Service(() => router, initial: _reply).detach);

    await _settleTap(tester);
    expect(_openThread(tester).topicId, 42);
    expect(_openThread(tester).highlightPostId, 7);

    await _passSplash(tester);
    expect(find.byType(ForumThreadScreen), findsOneWidget);

    router.pop();
    await _settleTap(tester);
    expect(find.byType(PracticeScreen), findsOneWidget);
  });

  testWidgets('a push without a post opens the topic at the top', (
    tester,
  ) async {
    final router = await _pumpApp(tester);
    addTearDown(_Service(() => router).detach);

    FirebaseMessagingPlatform.onMessageOpenedApp.add(
      const RemoteMessage(
        data: {'topic_id': '42', 'event': 'moderation_decided'},
      ),
    );
    await _settleTap(tester);

    expect(_openThread(tester).topicId, 42);
    expect(_openThread(tester).highlightPostId, isNull);
    await _passSplash(tester);
  });

  for (final (what, data) in [
    ('names no topic', {'event': 'moderation_decided'}),
    // The topic was deleted along with the rejected post.
    ('has an empty topic', {'event': 'post_rejected', 'topic_id': ''}),
    ('has a malformed topic', {'event': 'reply_added', 'topic_id': '4x2'}),
  ]) {
    testWidgets('a push that $what goes nowhere', (tester) async {
      final router = await _pumpApp(tester);
      addTearDown(_Service(() => router).detach);
      var navigations = 0;
      void count() => navigations++;
      router.routerDelegate.addListener(count);
      addTearDown(() => router.routerDelegate.removeListener(count));

      FirebaseMessagingPlatform.onMessageOpenedApp.add(
        RemoteMessage(data: data),
      );
      await _settleTap(tester);

      expect(navigations, 0);
      expect(find.byType(ForumThreadScreen), findsNothing);
      await _passSplash(tester);
    });
  }

  testWidgets('nothing opens once detached', (tester) async {
    final router = await _pumpApp(tester);
    _Service(() => router, initial: _reply).detach();

    FirebaseMessagingPlatform.onMessageOpenedApp.add(_reply);
    await _settleTap(tester);

    expect(find.byType(ForumThreadScreen), findsNothing);
    await _passSplash(tester);
  });

  test('the background handler completes', () async {
    await expectLater(pushBackgroundMessageHandler(_reply), completes);
  });
}

class _Service extends PushMessageRouterService {
  _Service(super.routerAccessor, {RemoteMessage? initial})
    : messaging = _FakeMessaging(initial);

  @override
  final FirebaseMessaging messaging;
}

class _FakeMessaging extends Fake implements FirebaseMessaging {
  _FakeMessaging(this.initial);

  final RemoteMessage? initial;

  @override
  Future<RemoteMessage?> getInitialMessage() async => initial;
}
