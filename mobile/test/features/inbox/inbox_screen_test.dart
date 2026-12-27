import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:learning_studio_mobile/core/theme/app_theme.dart';
import 'package:learning_studio_mobile/core/theme/studio_theme.dart';
import 'package:learning_studio_mobile/features/forum/screens/forum_conversations_screen.dart';
import 'package:learning_studio_mobile/features/forum/screens/forum_notifications_screen.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_api.dart';
import 'package:learning_studio_mobile/features/inbox/inbox_providers.dart';
import 'package:learning_studio_mobile/features/inbox/inbox_screen.dart';
import 'package:learning_studio_mobile/services/api_service.dart';
import 'package:learning_studio_mobile/services/auth_service.dart';
import 'package:learning_studio_mobile/services/user_profile_service.dart';

import '../../support/phones.dart';
import '../forum/support/forum_test_support.dart';

Future<void> _pump(
  WidgetTester tester,
  FakeForumApi api, {
  bool loggedIn = true,
  Brightness brightness = Brightness.dark,
}) async {
  Widget page(String name) => Scaffold(body: Text('PAGE $name'));
  final router = GoRouter(
    initialLocation: '/inbox',
    routes: [
      GoRoute(path: '/inbox', builder: (_, _) => const InboxScreen()),
      for (final (path, name) in [
        ('/notifications', 'forumNotifications'),
        ('/messages', 'forumMessages'),
        ('/messages/:username', 'forumConversation'),
        ('/topics/:id', 'forumTopic'),
      ])
        GoRoute(path: path, name: name, builder: (_, _) => page(name)),
    ],
  );
  addTearDown(router.dispose);
  await tester.pumpWidget(
    ProviderScope(
      // A failure shows at once, rather than after Riverpod's retries.
      retry: (_, _) => null,
      overrides: [
        forumApiProvider.overrideWithValue(api),
        authServiceProvider.overrideWith(
          () => FakeAuthService(loggedIn: loggedIn),
        ),
        userProfileServiceProvider.overrideWith(
          () => FakeUserProfileService(username: 'tester'),
        ),
      ],
      child: MaterialApp.router(
        theme: AppTheme.build(brightness, AppDensity.cozy),
        routerConfig: router,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

FakeForumApi _full() => FakeForumApi()
  ..notifications = [
    for (var i = 1; i <= 6; i++)
      notification(id: i, topicId: i, topicTitle: 'Topic $i'),
  ]
  ..conversations = [
    for (var i = 1; i <= 6; i++)
      conversation(id: i, otherUsername: 'member$i', lastMessageBody: 'Hi $i'),
  ];

void main() {
  setUpAll(loadAppFonts);

  testWidgets('signed out it asks for sign-in and fetches nothing', (
    tester,
  ) async {
    final api = _full();
    await _pump(tester, api, loggedIn: false);
    expect(find.text('Sign in to see your inbox'), findsOneWidget);
    expect(find.text('Notifications'), findsNothing);
    expect(api.fetchNotificationsCalls, isEmpty);
  });

  testWidgets('shows the first few of each list', (tester) async {
    usePhone(tester, (width: 393, scale: 1), height: 3000);
    await _pump(tester, _full());
    expect(
      find.byType(NotificationCard),
      findsNWidgets(InboxScreen.previewLength),
    );
    expect(
      find.byType(ConversationTile),
      findsNWidgets(InboxScreen.previewLength),
    );
  });

  for (final (label, name) in [
    ('See all notifications', 'forumNotifications'),
    ('See all messages', 'forumMessages'),
  ]) {
    testWidgets('"$label" opens the whole list', (tester) async {
      usePhone(tester, (width: 393, scale: 1), height: 3000);
      await _pump(tester, _full());
      await tester.tap(find.bySemanticsLabel(label));
      await tester.pumpAndSettle();
      expect(find.text('PAGE $name'), findsOneWidget);
    });
  }

  testWidgets('a message opens its conversation', (tester) async {
    usePhone(tester, (width: 393, scale: 1), height: 3000);
    await _pump(tester, _full());
    await tester.tap(find.text('member1'));
    await tester.pumpAndSettle();
    expect(find.text('PAGE forumConversation'), findsOneWidget);
  });

  testWidgets('says when there is nothing', (tester) async {
    await _pump(tester, FakeForumApi());
    expect(find.text('No notifications yet.'), findsOneWidget);
    expect(find.text('No messages yet.'), findsOneWidget);
  });

  testWidgets('a list that fails says so, and Retry reads it again', (
    tester,
  ) async {
    usePhone(tester, (width: 393, scale: 1), height: 3000);
    final api = _full()
      ..failNotificationsWith = ApiException('down', statusCode: 503);
    await _pump(tester, api);
    expect(find.text('Could not load notifications.'), findsOneWidget);
    expect(find.byType(ConversationTile), findsWidgets);

    api.failNotificationsWith = null;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(find.text('Could not load notifications.'), findsNothing);
    expect(find.byType(NotificationCard), findsWidgets);
  });

  test('the unread count adds both lists, and is 0 while signed out', () async {
    for (final (loggedIn, expected) in [(true, 5), (false, 0)]) {
      final container = ProviderContainer(
        overrides: [
          forumApiProvider.overrideWithValue(
            FakeForumApi()
              ..unreadCount = 2
              ..unreadConversationCount = 3,
          ),
          authServiceProvider.overrideWith(
            () => FakeAuthService(loggedIn: loggedIn),
          ),
        ],
      );
      addTearDown(container.dispose);
      container.listen(inboxUnreadCountProvider, (_, _) {});
      await pumpEventQueue();
      expect(container.read(inboxUnreadCountProvider), expected);
    }
  });

  for (final phone in testPhones) {
    testWidgets('fits and is accessible: ${phoneName(phone)}', (tester) async {
      usePhone(tester, phone);
      await _pump(tester, _full());
      expect(tester.takeException(), isNull);
      await expectAccessible(tester);
    });
  }
}
