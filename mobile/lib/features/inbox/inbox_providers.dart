import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import '../forum/providers/forum_providers.dart';

part 'inbox_providers.g.dart';

/// Unread notifications plus conversations with unread messages, for the badge
/// on the Inbox tab. A count that is still loading, or that failed, adds
/// nothing.
@riverpod
int inboxUnreadCount(Ref ref) {
  final viewer = ref.watch(forumViewerProvider);
  final notifications = ref.watch(unreadNotificationCountProvider(viewer));
  final conversations = ref.watch(unreadConversationCountProvider(viewer));
  return (notifications.value ?? 0) + (conversations.value ?? 0);
}

/// Reads the unread counts again.
void refreshInboxCounts(WidgetRef ref) {
  final viewer = ref.read(forumViewerProvider);
  ref.invalidate(unreadNotificationCountProvider(viewer));
  ref.invalidate(unreadConversationCountProvider(viewer));
}

/// Reads the counts and both lists again. The Inbox tab stays alive behind the
/// other tabs, so its lists do not renew themselves when it is opened.
void refreshInbox(WidgetRef ref) {
  final viewer = ref.read(forumViewerProvider);
  refreshInboxCounts(ref);
  ref.invalidate(notificationsFeedProvider(viewer));
  ref.invalidate(conversationsFeedProvider(viewer));
}
