import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../features/inbox/inbox_providers.dart';
import '../../features/practice/services/practice_service.dart';
import '../../shared/widgets/page_column.dart';
import 'app_router.dart';

/// A tab in [MainShell]'s navigation bar.
class ShellDestination {
  const ShellDestination({
    required this.route,
    required this.icon,
    required this.label,
  });

  final String route;

  /// One glyph for both states: Lucide has no filled variants, so selection is
  /// carried by colour and the indicator pill.
  final IconData icon;

  final String label;
}

/// The three tabs: Practice, Forum and Inbox.
///
/// No AppBar here on purpose: every screen builds its own Scaffold and AppBar.
class MainShell extends ConsumerStatefulWidget {
  const MainShell({super.key, required this.navigationShell});

  /// Supplied by `StatefulShellRoute.indexedStack`; also the tab switcher.
  final StatefulNavigationShell navigationShell;

  /// In the order of the branches in `app_router.dart`, because
  /// [StatefulNavigationShell.goBranch] addresses them by position.
  static const List<ShellDestination> destinations = [
    ShellDestination(
      route: AppRoutes.practice,
      icon: LucideIcons.codeXml,
      label: 'Practice',
    ),
    ShellDestination(
      route: AppRoutes.forum,
      icon: LucideIcons.messagesSquare,
      label: 'Forum',
    ),
    ShellDestination(
      route: AppRoutes.inbox,
      icon: LucideIcons.inbox,
      label: 'Inbox',
    ),
  ];

  @override
  ConsumerState<MainShell> createState() => _MainShellState();
}

class _MainShellState extends ConsumerState<MainShell> {
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onResume: _onResume);
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  void _onResume() {
    // Only the tab itself: a full list opened from it may be scrolled several
    // pages down, and reading it again would throw those pages away.
    final location = GoRouter.of(context).state.matchedLocation;
    if (location == AppRoutes.practice) refreshPractice(ref);
    if (location == AppRoutes.inbox) {
      refreshInbox(ref);
    } else {
      refreshInboxCounts(ref);
    }
  }

  void _onDestinationSelected(int index) {
    // Tapping the tab you are already on goes back to its root, as is usual on
    // both iOS and Android.
    final shell = widget.navigationShell;
    shell.goBranch(index, initialLocation: index == shell.currentIndex);
    switch (MainShell.destinations[index].route) {
      case AppRoutes.practice:
        refreshPractice(ref);
      case AppRoutes.inbox:
        refreshInbox(ref);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: widget.navigationShell,
      // Flutter caps these labels at 1.3x, which fits three tabs on the
      // narrowest phones.
      // On a wide screen the tabs stay under the page, and the bar's colour
      // runs on to both edges.
      bottomNavigationBar: PageColumn.bar(
        color:
            NavigationBarTheme.of(context).backgroundColor ??
            Theme.of(context).colorScheme.surfaceContainer,
        child: NavigationBar(
          selectedIndex: widget.navigationShell.currentIndex,
          onDestinationSelected: _onDestinationSelected,
          destinations: [
            for (final d in MainShell.destinations)
              NavigationDestination(
                icon: d.route == AppRoutes.inbox
                    ? _UnreadBadge(child: Icon(d.icon))
                    : Icon(d.icon),
                label: d.label,
                tooltip: d.label,
              ),
          ],
        ),
      ),
    );
  }
}

/// Puts the number of unread notifications and conversations on [child].
class _UnreadBadge extends ConsumerWidget {
  const _UnreadBadge({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final unread = ref.watch(inboxUnreadCountProvider);
    return Badge(
      isLabelVisible: unread > 0,
      label: Text(
        unread > 99 ? '99+' : '$unread',
        semanticsLabel: '$unread unread',
      ),
      child: child,
    );
  }
}
