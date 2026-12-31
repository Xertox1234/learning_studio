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
import 'services/play_service.dart';
import 'services/practice_service.dart';
import 'widgets/any_time.dart';
import 'widgets/practice_parts.dart';

/// The Practice tab: the questions Alto picked, from the lessons a learner has
/// finished on the website, and under them puzzles and films for any time.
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
                    'Quick puzzles and short films, and a few questions from '
                    'the lessons you have finished on the website.',
              )
            : _Practice(key: ValueKey(viewer), viewer: viewer),
      ),
    );
  }
}

class _Practice extends ConsumerStatefulWidget {
  const _Practice({super.key, required this.viewer});

  final String viewer;

  @override
  ConsumerState<_Practice> createState() => _PracticeState();
}

class _PracticeState extends ConsumerState<_Practice> {
  /// Someone may have subscribed on the website in the meantime.
  late final AppLifecycleListener _lifecycle = AppLifecycleListener(
    onResume: () => ref.invalidate(playOverviewProvider),
  );

  @override
  void initState() {
    super.initState();
    _lifecycle; // starts to listen
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  Future<void> _refreshSet() async {
    refreshPractice(ref);
    try {
      await ref.read(practiceSetProvider(widget.viewer).future);
    } catch (_) {
      // The page shows the error and Try again.
    }
  }

  Future<void> _refreshPlay() async {
    ref.invalidate(playOverviewProvider);
    try {
      await ref.read(playOverviewProvider(widget.viewer).future);
    } catch (_) {
      // The same.
    }
  }

  Future<void> _refresh() => Future.wait([_refreshSet(), _refreshPlay()]);

  @override
  Widget build(BuildContext context) {
    final next = ref.watch(practiceSetProvider(widget.viewer));
    final play = ref.watch(playOverviewProvider(widget.viewer));
    // After a failed refresh the value is still the one before it.
    final set = next.hasError ? null : next.value;
    final overview = play.hasError ? null : play.value;
    final bothFailed = next.hasError && play.hasError;
    return RefreshIndicator(
      onRefresh: _refresh,
      child: ListView(
        // A short page must still scroll, or a pull cannot refresh it.
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.all(context.studio.padScreen),
        children: [
          if (next.hasError)
            PracticeMessage.error(
              next.error!,
              onRetry: bothFailed ? _refresh : _refreshSet,
            )
          // What an empty set means depends on the other answer.
          else if (set == null ||
              (set.cards.isEmpty && overview == null && play.isLoading))
            const Padding(
              padding: EdgeInsets.all(AppSpacing.xl),
              child: Center(
                child: CircularProgressIndicator(
                  semanticsLabel: 'Choosing your questions',
                ),
              ),
            )
          else if (set.cards.isEmpty)
            _NothingDue(hasFinishedLesson: overview?.hasFinishedLesson ?? true)
          else
            _SetCard(
              set: set,
              onStart: () => context.push(AppRoutes.practiceSet),
            ),
          if (overview != null && overview.subjects.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.lg),
              child: AnyTime(overview: overview),
            )
          else if (play.hasError && !bothFailed)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.lg),
              child: AnyTimeFailed(error: play.error!, onRetry: _refreshPlay),
            ),
        ],
      ),
    );
  }
}

/// Alto beside a few words. Large text needs his room.
class _AltoCard extends StatelessWidget {
  const _AltoCard({required this.child, required this.altoHeight});

  final Widget child;
  final double altoHeight;

  @override
  Widget build(BuildContext context) => StudioCard(
    child: Row(
      spacing: AppSpacing.sm,
      children: [
        Expanded(child: child),
        if (MediaQuery.textScalerOf(context).scale(16) < 24)
          Alto(height: altoHeight),
      ],
    ),
  );
}

class _NothingDue extends StatelessWidget {
  const _NothingDue({required this.hasFinishedLesson});

  final bool hasFinishedLesson;

  @override
  Widget build(BuildContext context) => _AltoCard(
    altoHeight: 100,
    child: Text(
      hasFinishedLesson
          ? "You're up to date. Alto will bring skills back when it's time."
          : 'Finish a lesson on the website and Alto will pick practice for '
                'you.',
      style: Theme.of(context).textTheme.bodyLarge,
    ),
  );
}

class _SetCard extends StatelessWidget {
  const _SetCard({required this.set, required this.onStart});

  final PracticeSet set;
  final VoidCallback onStart;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return _AltoCard(
      altoHeight: 130,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Alto picked ${numberInWords(set.cards.length).toLowerCase()} '
            'for you',
            style: theme.textTheme.titleLarge,
          ),
          const SizedBox(height: 6),
          Text(
            'From ${set.courseTitle}. Always free.',
            style: theme.textTheme.bodyMedium?.copyWith(
              color: context.studio.ink2,
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          FilledButton(onPressed: onStart, child: const Text('Start')),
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
