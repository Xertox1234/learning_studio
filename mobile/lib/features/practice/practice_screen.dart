import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/constants/app_spacing.dart';
import '../../core/routing/app_router.dart';
import '../../core/theme/studio_theme.dart';
import '../../services/auth_service.dart';
import '../../services/user_profile_service.dart';
import '../../shared/widgets/studio_surfaces.dart';
import '../forum/models/models.dart';
import '../forum/widgets/author_identity.dart';

/// The Practice tab: short sets of questions from the chapters a learner has
/// finished on the website. The questions are not built yet, and the page says
/// so.
class PracticeScreen extends StatelessWidget {
  const PracticeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ext = context.studio;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Practice'),
        actions: const [
          Padding(
            padding: EdgeInsets.only(right: AppSpacing.sm),
            child: _ProfileButton(),
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: EdgeInsets.all(ext.padScreen),
          children: [
            StudioCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const StudioTile(icon: LucideIcons.codeXml),
                  const SizedBox(height: AppSpacing.md),
                  Text(
                    'Quick practice is on its way',
                    style: theme.textTheme.titleLarge,
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  Text(
                    'Five short questions at a time, from the chapters you '
                    'have finished on the website. You tap or type the '
                    'missing code.',
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: ext.ink2,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Opens the profile: the member's picture, or a plain person when nobody is
/// signed in.
class _ProfileButton extends ConsumerWidget {
  const _ProfileButton();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // The profile is only watched once signed in: it fetches the account, and
    // signed out that request fails and is retried for ever.
    final isAuthenticated = ref.watch(
      authServiceProvider.select((s) => s.isAuthenticated),
    );
    final profile = isAuthenticated
        ? ref.watch(userProfileServiceProvider).value
        : null;
    return IconButton(
      tooltip: 'Profile',
      onPressed: () => context.push(AppRoutes.profile),
      icon: profile == null
          ? const Icon(LucideIcons.circleUser)
          : AuthorAvatar(
              author: ForumAuthor(
                username: profile.username,
                displayName: profile.fullName,
                avatar: profile.avatar,
              ),
            ),
    );
  }
}
