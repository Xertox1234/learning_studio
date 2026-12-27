import 'dart:math' as math;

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
import '../auth/sign_in_prompt.dart';
import '../forum/models/models.dart';
import '../forum/providers/forum_providers.dart';
import '../forum/widgets/author_identity.dart';
import 'models/practice_set.dart';
import 'services/practice_service.dart';
import 'widgets/practice_parts.dart';

/// The Practice tab: a short set of questions from the lessons a learner has
/// finished on the website, chosen by what they are due to go over again.
class PracticeScreen extends ConsumerWidget {
  const PracticeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final viewer = ref.watch(forumViewerProvider);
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
        child: viewer == null
            ? const SignInPrompt(
                icon: LucideIcons.codeXml,
                title: 'Sign in to practise',
                message:
                    'A few short questions at a time, from the lessons you '
                    'have finished on the website.',
              )
            : _NextSet(viewer: viewer),
      ),
    );
  }
}

class _NextSet extends ConsumerWidget {
  const _NextSet({required this.viewer});

  final String viewer;

  Future<void> _refresh(WidgetRef ref) async {
    refreshPractice(ref);
    try {
      await ref.read(practiceSetProvider(viewer).future);
    } catch (_) {
      // The page shows the error and Try again.
    }
  }

  Future<void> _start(BuildContext context, WidgetRef ref) async {
    await context.push(AppRoutes.practiceSet);
    if (context.mounted) refreshPractice(ref);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final next = ref.watch(practiceSetProvider(viewer));
    final set = next.value;
    return RefreshIndicator(
      onRefresh: () => _refresh(ref),
      child: ListView(
        // A short page must still scroll, or a pull cannot refresh it.
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.all(context.studio.padScreen),
        children: [
          if (set == null && next.isLoading)
            const Padding(
              padding: EdgeInsets.all(AppSpacing.xl),
              child: Center(
                child: CircularProgressIndicator(
                  semanticsLabel: 'Choosing your questions',
                ),
              ),
            )
          else if (set == null)
            PracticeMessage.error(next.error!, onRetry: () => _refresh(ref))
          else if (set.cards.isEmpty)
            const PracticeMessage.nothingDue()
          else ...[
            _SetCard(set: set, onStart: () => _start(context, ref)),
            if (set.skills.isNotEmpty) _Skills(set: set),
          ],
        ],
      ),
    );
  }
}

class _SetCard extends StatelessWidget {
  const _SetCard({required this.set, required this.onStart});

  final PracticeSet set;
  final VoidCallback onStart;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final count = set.cards.length;
    // A question takes a little over half a minute, as the website says.
    final minutes = math.max(1, (count * 0.6).round());
    return StudioCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: AppSpacing.md,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  spacing: 6,
                  children: [
                    Text(
                      '${numberInWords(count)} quick '
                      '${count == 1 ? 'question' : 'questions'}',
                      style: theme.textTheme.titleLarge,
                    ),
                    Text(
                      'From ${set.courseTitle}. About $minutes '
                      '${minutes == 1 ? 'minute' : 'minutes'}.',
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: context.studio.ink2,
                      ),
                    ),
                  ],
                ),
              ),
              // Large text needs his room.
              if (MediaQuery.textScalerOf(context).scale(16) < 24)
                const Alto(height: 130),
            ],
          ),
          FilledButton(onPressed: onStart, child: const Text('Start')),
        ],
      ),
    );
  }
}

class _Skills extends StatelessWidget {
  const _Skills({required this.set});

  final PracticeSet set;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ext = context.studio;
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: AppSpacing.sm,
        children: [
          Text('Skills in this set', style: theme.textTheme.titleMedium),
          StudioCard(
            padding: EdgeInsets.symmetric(horizontal: ext.padCard, vertical: 4),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (i, skill) in set.skills.indexed) ...[
                  if (i > 0) const Divider(height: 1),
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    child: Text(
                      skill.name,
                      style: theme.textTheme.bodyLarge?.copyWith(
                        color: theme.colorScheme.onSurface,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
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
              ),
            ),
    );
  }
}
