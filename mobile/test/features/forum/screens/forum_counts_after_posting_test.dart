import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:learning_studio_mobile/features/forum/models/models.dart';
import 'package:learning_studio_mobile/features/forum/providers/forum_providers.dart';
import 'package:learning_studio_mobile/features/forum/screens/forum_composer_screen.dart';
import 'package:learning_studio_mobile/features/forum/screens/forum_thread_screen.dart';
import 'package:learning_studio_mobile/features/forum/screens/forum_topics_screen.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_api.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_unlock_store.dart';
import 'package:learning_studio_mobile/services/auth_service.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../support/forum_test_support.dart';

/// [screen], with the forum home's numbers watched behind it as the forum tab
/// does. They must be fetched again once something was posted or deleted.
Future<FakeForumApi> _pump(WidgetTester tester, Widget screen) async {
  final api = FakeForumApi()
    ..topicDetail = topicDetail()
    ..posts = CursorPage(items: [post(id: 1, canDelete: true)]);
  final router = GoRouter(
    routes: [
      GoRoute(path: '/', builder: (_, _) => screen),
      GoRoute(
        path: '/compose',
        name: 'forumCompose',
        builder: (_, state) =>
            ForumComposerScreen(args: state.extra! as ForumComposeArgs),
      ),
    ],
  );
  addTearDown(router.dispose);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        forumApiProvider.overrideWithValue(api),
        forumUnlockStoreProvider.overrideWithValue(FakeForumUnlockStore()),
        authServiceProvider.overrideWith(() => FakeAuthService(loggedIn: true)),
      ],
      child: Consumer(
        builder: (context, ref, child) {
          final viewer = ref.watch(forumViewerProvider);
          ref
            ..watch(categoriesProvider(viewer))
            ..watch(homeRecentTopicsProvider(viewer))
            ..watch(communityStatsProvider);
          return child!;
        },
        child: MaterialApp.router(routerConfig: router),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return api;
}

List<int> _fetches(FakeForumApi api) => [
  api.fetchCategoriesCalls,
  api.recentTopicsLimits.length,
  api.communityStatsCalls,
];

Future<void> _post(WidgetTester tester) async {
  await tester.enterText(find.byType(TextField).last, 'Some words');
  await tester.pumpAndSettle();
  await tester.tap(find.widgetWithText(FilledButton, 'Post'));
  await tester.pumpAndSettle();
  expect(find.byType(ForumComposerScreen), findsNothing);
}

void main() {
  testWidgets('a new topic', (tester) async {
    final api = await _pump(
      tester,
      const ForumTopicsScreen(boardSlug: 'general', boardTitle: 'General'),
    );
    final before = _fetches(api);
    await tester.tap(find.text('New topic'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, 'A title');
    await _post(tester);
    expect(_fetches(api), [for (final n in before) n + 1]);
  });

  testWidgets('a reply', (tester) async {
    final api = await _pump(tester, const ForumThreadScreen(topicId: 10));
    final before = _fetches(api);
    await tester.tap(find.widgetWithText(FloatingActionButton, 'Reply'));
    await tester.pumpAndSettle();
    await _post(tester);
    expect(_fetches(api), [for (final n in before) n + 1]);
  });

  testWidgets('a deleted post', (tester) async {
    final api = await _pump(tester, const ForumThreadScreen(topicId: 10));
    final before = _fetches(api);
    await tester.tap(find.byIcon(LucideIcons.ellipsisVertical));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(TextButton, 'Delete'));
    await tester.pumpAndSettle();
    expect(_fetches(api), [for (final n in before) n + 1]);
  });

  testWidgets('a reply, when the reader leaves while it is fetched', (
    tester,
  ) async {
    final api = await _pump(
      tester,
      Builder(
        builder: (context) => TextButton(
          onPressed: () => Navigator.push(
            context,
            MaterialPageRoute<void>(
              builder: (_) => const ForumThreadScreen(topicId: 10),
            ),
          ),
          child: const Text('Open'),
        ),
      ),
    );
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    final before = _fetches(api);
    final gate = api.fetchPostsGate = Completer<void>();
    await tester.tap(find.widgetWithText(FloatingActionButton, 'Reply'));
    await tester.pumpAndSettle();
    await _post(tester);
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.byType(ForumThreadScreen), findsNothing);
    gate.complete();
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(_fetches(api), [for (final n in before) n + 1]);
  });
}
