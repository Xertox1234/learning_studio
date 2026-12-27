import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/constants/app_spacing.dart';
import '../../core/theme/studio_theme.dart';
import '../../services/auth_service.dart';
import '../../services/user_profile_service.dart';
import '../auth/sign_in_prompt.dart';
import '../forum/providers/forum_providers.dart';
import '../forum/screens/forum_conversations_screen.dart';
import '../forum/screens/forum_notifications_screen.dart';
import '../forum/widgets/forum_style.dart';
import 'inbox_providers.dart';

/// The Inbox tab: the latest notifications and messages, each with a way to the
/// full list.
class InboxScreen extends ConsumerWidget {
  const InboxScreen({super.key});

  /// How many rows of each list show here.
  static const int previewLength = 4;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isAuthenticated = ref.watch(
      authServiceProvider.select((s) => s.isAuthenticated),
    );
    return Scaffold(
      appBar: AppBar(title: const Text('Inbox')),
      body: SafeArea(
        child: isAuthenticated
            ? const _InboxLists()
            : const SignInPrompt(
                icon: LucideIcons.inbox,
                title: 'Sign in to see your inbox',
                message:
                    'Replies to your topics, mentions and messages from other '
                    'members show up here.',
              ),
      ),
    );
  }
}

class _InboxLists extends ConsumerWidget {
  const _InboxLists();

  Future<void> _refresh(WidgetRef ref) async {
    final viewer = ref.read(forumViewerProvider);
    refreshInbox(ref);
    try {
      await Future.wait([
        ref.read(notificationsFeedProvider(viewer).future),
        ref.read(conversationsFeedProvider(viewer).future),
      ]);
    } catch (_) {
      // Each section shows its own error and Retry.
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final viewer = ref.watch(forumViewerProvider);
    final notifications = ref.watch(notificationsFeedProvider(viewer));
    final conversations = ref.watch(conversationsFeedProvider(viewer));
    final myUsername = ref.watch(
      userProfileServiceProvider.select((s) => s.value?.username),
    );
    return RefreshIndicator(
      onRefresh: () => _refresh(ref),
      child: ListView(
        // A short inbox must still scroll, or a pull cannot refresh it.
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.all(context.studio.padScreen),
        children: [
          _Section(
            title: 'Notifications',
            async: notifications,
            errorText: 'Could not load notifications.',
            emptyText: 'No notifications yet.',
            onRetry: () => ref.invalidate(notificationsFeedProvider(viewer)),
            onSeeAll: () => context.pushNamed('forumNotifications'),
            rows: (paged) => [
              for (final group in groupNotifications(
                paged.items,
              ).take(InboxScreen.previewLength))
                NotificationCard(
                  group: group,
                  onTap: () => openNotificationGroup(context, ref, group),
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.lg),
          _Section(
            title: 'Messages',
            async: conversations,
            errorText: 'Could not load your messages.',
            emptyText: 'No messages yet.',
            onRetry: () => ref.invalidate(conversationsFeedProvider(viewer)),
            onSeeAll: () => context.pushNamed('forumMessages'),
            rows: (paged) => [
              for (final conversation in paged.items.take(
                InboxScreen.previewLength,
              ))
                ConversationTile(
                  conversation: conversation,
                  myUsername: myUsername,
                  onTap: () => openConversation(context, conversation),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Section<T> extends StatelessWidget {
  const _Section({
    required this.title,
    required this.async,
    required this.errorText,
    required this.emptyText,
    required this.onRetry,
    required this.onSeeAll,
    required this.rows,
  });

  final String title;
  final AsyncValue<T> async;
  final String errorText;
  final String emptyText;
  final VoidCallback onRetry;
  final VoidCallback onSeeAll;
  final List<Widget> Function(T value) rows;

  @override
  Widget build(BuildContext context) {
    // A value wins over an error: a refresh that fails keeps the last rows.
    final Widget body;
    if (async.hasValue) {
      final children = rows(async.requireValue);
      body = children.isEmpty
          ? Padding(
              padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
              child: Text(
                emptyText,
                style: Theme.of(
                  context,
                ).textTheme.bodyMedium?.copyWith(color: context.studio.ink2),
              ),
            )
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: AppSpacing.sm,
              children: children,
            );
    } else if (async.hasError) {
      body = Row(
        children: [
          Expanded(child: Text(errorText)),
          TextButton(onPressed: onRetry, child: const Text('Retry')),
        ],
      );
    } else {
      body = const Padding(
        padding: EdgeInsets.all(AppSpacing.md),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(child: ForumSectionHeader(title)),
            TextButton(
              onPressed: onSeeAll,
              child: Text(
                'See all',
                semanticsLabel: 'See all ${title.toLowerCase()}',
              ),
            ),
          ],
        ),
        body,
      ],
    );
  }
}
