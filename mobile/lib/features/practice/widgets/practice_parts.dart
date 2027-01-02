import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/studio_theme.dart';
import '../../../services/api_service.dart';
import '../../forum/models/models.dart';
import '../../forum/providers/forum_providers.dart';
import '../../forum/screens/forum_composer_screen.dart';

const _numbers = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];

/// A small number in words, to start a sentence with.
String numberInWords(int number) =>
    number < _numbers.length ? _numbers[number] : '$number';

/// How a round of [length] went, [firstTime] of them at the first try.
String roundTitle(int firstTime, int length) {
  final all = numberInWords(length).toLowerCase();
  if (firstTime == length) return 'All $all first time';
  final some = firstTime == 0 ? 'None' : numberInWords(firstTime);
  return '$some of $all first time';
}

/// Alto, the tutor: he breathes, blinks and looks around. He stands still for
/// someone who asked for less motion. Decoration, so a screen reader passes
/// over him.
class Alto extends StatelessWidget {
  const Alto({super.key, required this.height});

  final double height;

  @override
  Widget build(BuildContext context) {
    final width = height * 4 / 5; // the shape of both pictures
    final still = Image.asset(
      'assets/tutor/alto.webp',
      width: width,
      height: height,
      cacheHeight: (height * MediaQuery.devicePixelRatioOf(context)).round(),
      excludeFromSemantics: true,
    );
    if (MediaQuery.disableAnimationsOf(context)) return still;
    return Image.asset(
      'assets/tutor/alto-idle.webp',
      width: width,
      height: height,
      excludeFromSemantics: true,
      // The film takes a moment to load.
      frameBuilder: (_, film, frame, _) => frame == null ? still : film,
      errorBuilder: (_, _, _) => still,
    );
  }
}

/// A page's one message, with what to do about it.
class PracticeMessage extends StatelessWidget {
  const PracticeMessage({
    super.key,
    required this.title,
    this.text,
    this.action,
  });

  /// Nothing is due now.
  const PracticeMessage.nothingDue({super.key, this.action})
    : title = 'Nothing to practise right now',
      text =
          'Your skills come back here when it is time to go over them again. '
          'New ones join when you finish a lesson on the website.';

  /// The set could not be loaded.
  PracticeMessage.error(
    Object error, {
    super.key,
    required VoidCallback onRetry,
  }) : title = 'Your practice could not be loaded',
       text = error is ApiException
           ? error.message
           : 'Something went wrong. Please try again.',
       action = FilledButton(
         onPressed: onRetry,
         child: const Text('Try again'),
       );

  final String title;
  final String? text;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final gap = context.studio.gapY;
    return Column(
      children: [
        const Alto(height: 160),
        SizedBox(height: gap),
        Text(
          title,
          style: theme.textTheme.titleLarge,
          textAlign: TextAlign.center,
        ),
        if (text case final text?) ...[
          SizedBox(height: gap),
          Text(
            text,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: context.studio.ink2,
            ),
            textAlign: TextAlign.center,
          ),
        ],
        if (action case final action?) ...[
          SizedBox(height: gap * 2),
          SizedBox(width: double.infinity, child: action),
        ],
      ],
    );
  }
}

/// Lets the learner choose a forum, then write a topic in it. The question they
/// came from stays open behind, and its text starts the topic's title.
Future<void> askForum(BuildContext context, {required String question}) async {
  final board = await showModalBottomSheet<ForumBoard>(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => const _ForumChoice(),
  );
  if (board == null || !context.mounted) return;
  final container = ProviderScope.containerOf(context, listen: false);
  final posted = await context.pushNamed<bool>(
    'forumCompose',
    extra: ForumComposeArgs.topic(
      boardSlug: board.slug,
      boardTitle: board.title,
      canPoll: board.canPoll,
      initialTitle: question,
    ),
  );
  if (posted == true) refreshForumCounts(container);
}

class _ForumChoice extends ConsumerWidget {
  const _ForumChoice();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final padding = EdgeInsets.symmetric(horizontal: context.studio.padScreen);
    final forums = ref.watch(boardsProvider);
    final open = [
      for (final forum in forums.value ?? const <ForumBoard>[])
        if (forum.canPost) forum,
    ];
    return ListView(
      shrinkWrap: true,
      padding: const EdgeInsets.only(bottom: 16),
      children: [
        Padding(
          padding: padding,
          child: Text(
            'Where do you want to ask?',
            style: theme.textTheme.titleLarge,
          ),
        ),
        for (final forum in open)
          ListTile(
            contentPadding: padding,
            title: Text(forum.title),
            subtitle: forum.description.isEmpty
                ? null
                : Text(forum.description),
            onTap: () => Navigator.pop(context, forum),
          ),
        if (open.isEmpty)
          Padding(
            padding: padding.copyWith(top: 16, bottom: 16),
            child: forums.isLoading && !forums.hasError
                ? const Center(child: CircularProgressIndicator())
                : Text(
                    forums.hasError
                        ? 'The forum could not be loaded. Please try again '
                              'later.'
                        : 'There is no forum you can post in yet.',
                    style: theme.textTheme.bodyMedium,
                  ),
          ),
      ],
    );
  }
}
