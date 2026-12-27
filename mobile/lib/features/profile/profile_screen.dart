import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../core/constants/app_brand.dart';
import '../../core/routing/app_router.dart';
import '../../core/theme/studio_theme.dart';
import '../forum/widgets/author_identity.dart' show forumAvatarRadius;
import '../../models/user_profile.dart';
import '../../services/push_registration_service.dart';
import '../../services/user_profile_service.dart';
import '../../services/auth_service.dart';
import '../../shared/widgets/studio_surfaces.dart';
import '../auth/sign_in_prompt.dart';
import 'forum_notification_settings_card.dart';

/// The signed-in member's name, details and account settings; signed out, where
/// to sign in. Opened from the avatar on Practice.
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Auth is checked BEFORE userProfileServiceProvider is watched, and that
    // order is load-bearing. That provider auto-fetches GET /auth/user/ in
    // build(); signed out it 401s, Riverpod 3.x reschedules the failed fetch on
    // a backoff timer forever.
    final isAuthenticated = ref.watch(
      authServiceProvider.select((s) => s.isAuthenticated),
    );
    if (!isAuthenticated) {
      return const _SignedOutProfile();
    }

    final profileAsync = ref.watch(userProfileServiceProvider);
    final ext =
        Theme.of(context).extension<StudioTheme>() ?? StudioTheme.fallback;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Profile'),
        actions: [
          IconButton(
            icon: const Icon(LucideIcons.settings),
            tooltip: 'Settings',
            onPressed: () => context.push(AppRoutes.settings),
          ),
        ],
      ),
      body: profileAsync.when(
        data: (profile) {
          if (profile == null) {
            return const Center(child: Text('No profile data available'));
          }

          return RefreshIndicator(
            onRefresh: () async {
              await ref.read(userProfileServiceProvider.notifier).refresh();
            },
            child: SingleChildScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: EdgeInsets.all(ext.padScreen),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Profile Header
                  _ProfileHeader(profile: profile),

                  SizedBox(height: ext.gapY * 2),

                  // Profile Details Section
                  _ProfileDetailsSection(profile: profile),

                  SizedBox(height: ext.gapY * 2),

                  // Settings Section
                  const _ForumSection(),

                  SizedBox(height: ext.gapY * 2),

                  // Logout Button
                  _LogoutButton(),

                  SizedBox(height: ext.gapY * 2),
                ],
              ),
            ),
          );
        },
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, stack) => Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                LucideIcons.circleAlert,
                size: 64,
                color: Theme.of(context).colorScheme.error,
              ),
              const SizedBox(height: 16),
              Text(
                'Failed to load profile',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 8),
              Text(
                error.toString(),
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyMedium,
              ),
              const SizedBox(height: 16),
              ElevatedButton.icon(
                onPressed: () {
                  ref.read(userProfileServiceProvider.notifier).refresh();
                },
                icon: const Icon(LucideIcons.refreshCw),
                label: const Text('Retry'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Profile header with avatar, name, and email
class _ProfileHeader extends StatelessWidget {
  final UserProfile profile;

  const _ProfileHeader({required this.profile});

  @override
  Widget build(BuildContext context) {
    final ext =
        Theme.of(context).extension<StudioTheme>() ?? StudioTheme.fallback;
    return StudioCard(
      padding: EdgeInsets.all(ext.padCard),
      child: Column(
        children: [
          // Avatar: a rounded square, the same shape as the forum avatar.
          SizedBox.square(
            dimension: 100,
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: Theme.of(context).colorScheme.primaryContainer,
                borderRadius: forumAvatarRadius(100),
              ),
              child: Center(
                // Sized to the square, not the text scale, as
                // CircleAvatar did.
                child: MediaQuery.withNoTextScaling(
                  child: Text(
                    profile.username.isNotEmpty
                        ? profile.username[0].toUpperCase()
                        : '?',
                    style: Theme.of(context).textTheme.headlineLarge?.copyWith(
                      color: Theme.of(context).colorScheme.onPrimaryContainer,
                    ),
                  ),
                ),
              ),
            ),
          ),

          const SizedBox(height: 16),

          // Display name
          Text(
            profile.fullName,
            style: Theme.of(context).textTheme.headlineMedium,
            textAlign: TextAlign.center,
          ),

          const SizedBox(height: 4),

          // Username
          Text(
            '@${profile.username}',
            style: Theme.of(context).textTheme.labelSmall?.copyWith(
              letterSpacing: 0.06 * 11,
              color: ext.ink3,
            ),
          ),

          const SizedBox(height: 4),

          // Email
          Text(
            profile.email,
            style: Theme.of(
              context,
            ).textTheme.bodySmall?.copyWith(color: ext.ink2),
          ),
        ],
      ),
    );
  }
}

/// Details of the account.
class _ProfileDetailsSection extends StatelessWidget {
  final UserProfile profile;

  const _ProfileDetailsSection({required this.profile});

  @override
  Widget build(BuildContext context) {
    final ext =
        Theme.of(context).extension<StudioTheme>() ?? StudioTheme.fallback;
    return StudioCard(
      padding: EdgeInsets.all(ext.padCard),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Profile Details',
            style: Theme.of(context).textTheme.labelSmall?.copyWith(
              letterSpacing: 0.06 * 11,
              color: ext.ink3,
            ),
          ),
          const Divider(),

          // Member since
          _DetailRow(
            icon: LucideIcons.calendar,
            label: 'Member Since',
            value: _formatDate(profile.dateJoined),
          ),
        ],
      ),
    );
  }

  String _formatDate(DateTime date) {
    final months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    return '${months[date.month - 1]} ${date.year}';
  }
}

/// Detail row displaying an icon, label, and value
class _DetailRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;

  const _DetailRow({
    required this.icon,
    required this.label,
    required this.value,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 20, color: Theme.of(context).colorScheme.secondary),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 4),
              Text(value, style: Theme.of(context).textTheme.bodyMedium),
            ],
          ),
        ),
      ],
    );
  }
}

/// The member's forum choices and photos.
class _ForumSection extends ConsumerWidget {
  const _ForumSection();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ext =
        Theme.of(context).extension<StudioTheme>() ?? StudioTheme.fallback;
    return StudioCard(
      padding: EdgeInsets.all(ext.padCard),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Forum',
            style: Theme.of(context).textTheme.labelSmall?.copyWith(
              letterSpacing: 0.06 * 11,
              color: ext.ink3,
            ),
          ),
          const Divider(),

          // Digest and per-event choices, all about push and email. Offered
          // once this app can receive alerts: a switch for something that is
          // never sent would only mislead. The Inbox is always on.
          if (ref.watch(pushAvailableProvider)) ...[
            const ForumNotificationSettingsCard(),
            const Divider(),
          ],

          // The viewer's own forum photo library (todo 374)
          ListTile(
            leading: const Icon(LucideIcons.images),
            title: const Text('My forum photos'),
            subtitle: const Text('Photos you shared in forum posts'),
            trailing: const Icon(LucideIcons.chevronRight),
            onTap: () => context.push(AppRoutes.forumMyImages),
          ),
        ],
      ),
    );
  }
}

/// Logout button
class _LogoutButton extends ConsumerWidget {
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return OutlinedButton.icon(
      onPressed: () async {
        // Show confirmation dialog
        final confirmed = await showDialog<bool>(
          context: context,
          builder: (context) => AlertDialog(
            title: const Text('Logout'),
            content: const Text('Are you sure you want to logout?'),
            actions: [
              TextButton(
                onPressed: () => Navigator.of(context).pop(false),
                child: const Text('Cancel'),
              ),
              FilledButton(
                onPressed: () => Navigator.of(context).pop(true),
                child: const Text('Logout'),
              ),
            ],
          ),
        );

        if (confirmed == true) {
          // Check context is still mounted before async operation
          if (!context.mounted) return;

          try {
            // Forgets the profile too.
            await ref.read(authServiceProvider.notifier).signOut();

            // Check context is still mounted after async operation
            if (!context.mounted) return;

            // Show success message
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(content: Text('Logged out successfully')),
            );
          } catch (e) {
            if (!context.mounted) return;

            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                // Fixed text, never the raw exception (todo 704, audit L8).
                content: Text(
                  e is AuthException ? e.message : signOutFailedMessage,
                ),
                backgroundColor: Theme.of(context).colorScheme.error,
              ),
            );
          }
        }
      },
      icon: const Icon(LucideIcons.logOut),
      label: const Text('Logout'),
      style: OutlinedButton.styleFrom(
        foregroundColor: Theme.of(context).colorScheme.error,
        side: BorderSide(color: Theme.of(context).colorScheme.error),
      ),
    );
  }
}

/// The profile when nobody is signed in: where to sign in, and Settings.
class _SignedOutProfile extends StatelessWidget {
  const _SignedOutProfile();

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Profile'),
      actions: [
        IconButton(
          icon: const Icon(LucideIcons.settings),
          tooltip: 'Settings',
          onPressed: () => context.push(AppRoutes.settings),
        ),
      ],
    ),
    body: const SafeArea(
      child: SignInPrompt(
        icon: LucideIcons.circleUser,
        title: 'Sign in to ${AppBrand.name}',
        message:
            'Practise what you have learned on the website, and join the '
            'forum.',
      ),
    ),
  );
}
