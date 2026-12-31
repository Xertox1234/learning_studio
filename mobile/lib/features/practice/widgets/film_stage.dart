import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/constants/app_spacing.dart';
import '../../../core/theme/studio_theme.dart';
import '../services/film_captions.dart';
import '../services/film_player.dart';

/// Behind white signs on a film, whatever it shows.
const _backing = Color(0xB3000000);

/// A film with its controls, and its question when it asks.
///
/// An upright film fills the screen, and the question comes up over it. A wide
/// one is at the top with the question under it, or beside it when the phone
/// is on its side.
class FilmView extends StatelessWidget {
  const FilmView({
    super.key,
    required this.player,
    required this.onClose,
    this.question,
    this.note,
  });

  final FilmPlayer player;
  final VoidCallback onClose;

  /// Set while the film waits for its answer. It scrolls by itself.
  final Widget? question;
  final String? note;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, page) {
      final isOnItsSide = page.maxWidth > page.maxHeight;
      final isUpright = player.aspectRatio < 1;
      if (isOnItsSide) return _onItsSide(context);
      return isUpright ? _upright(context, page) : _wide(context, page);
    },
  );

  Widget _upright(BuildContext context, BoxConstraints page) => Scaffold(
    backgroundColor: Colors.black,
    body: Stack(
      fit: StackFit.expand,
      children: [
        _Picture(player: player, fit: BoxFit.cover),
        _Over(player: player, onClose: onClose, note: note),
        Align(
          alignment: Alignment.bottomCenter,
          child: _Rising(
            child: question == null
                ? null
                : ConstrainedBox(
                    constraints: BoxConstraints(
                      maxHeight: page.maxHeight * 0.6,
                    ),
                    child: _Sheet(child: question!),
                  ),
          ),
        ),
      ],
    ),
  );

  Widget _wide(BuildContext context, BoxConstraints page) => Scaffold(
    body: SafeArea(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _Controls(player: player, onClose: onClose, note: note),
          ConstrainedBox(
            constraints: BoxConstraints(maxHeight: page.maxHeight * 0.4),
            child: ColoredBox(
              key: const Key('film-box'),
              color: Colors.black,
              child: Center(
                heightFactor: 1,
                child: AspectRatio(
                  aspectRatio: player.stage == FilmStage.loading
                      ? 16 / 9
                      : player.aspectRatio,
                  child: _Picture(player: player, fit: BoxFit.contain),
                ),
              ),
            ),
          ),
          Expanded(
            child: _Rising(
              child:
                  question ??
                  _Below(
                    children: [
                      _Caption(player: player),
                      _Skip(player: player),
                    ],
                  ),
            ),
          ),
        ],
      ),
    ),
  );

  Widget _onItsSide(BuildContext context) => Scaffold(
    backgroundColor: Colors.black,
    body: Row(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Expanded(
          flex: 11,
          child: Stack(
            fit: StackFit.expand,
            children: [
              _Picture(player: player, fit: BoxFit.contain),
              _Over(
                player: player,
                onClose: onClose,
                note: note,
                // The films have a code window at the bottom right.
                skipAlignment: Alignment.centerLeft,
              ),
            ],
          ),
        ),
        if (question case final question?)
          Expanded(
            flex: 9,
            child: Material(
              key: const Key('film-panel'),
              color: context.studio.surface,
              child: SafeArea(left: false, child: question),
            ),
          ),
      ],
    ),
  );
}

/// The room under a wide film: the first child at its top and the last at its
/// bottom, or all of it scrolling when large text needs more.
class _Below extends StatelessWidget {
  const _Below({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final padding = context.studio.padScreen;
    return LayoutBuilder(
      builder: (context, room) => SingleChildScrollView(
        padding: EdgeInsets.all(padding),
        child: ConstrainedBox(
          constraints: BoxConstraints(
            minWidth: double.infinity,
            minHeight: (room.maxHeight - 2 * padding).clamp(0, double.infinity),
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            spacing: AppSpacing.sm,
            children: children,
          ),
        ),
      ),
    );
  }
}

/// What lies over a film that fills the screen.
class _Over extends StatelessWidget {
  const _Over({
    required this.player,
    required this.onClose,
    required this.note,
    this.skipAlignment = Alignment.center,
  });

  final FilmPlayer player;
  final VoidCallback onClose;
  final String? note;
  final Alignment skipAlignment;

  @override
  Widget build(BuildContext context) => SafeArea(
    child: Column(
      children: [
        _Controls(player: player, onClose: onClose, note: note),
        Expanded(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.end,
              spacing: AppSpacing.sm,
              children: [
                Flexible(
                  child: SingleChildScrollView(child: _Caption(player: player)),
                ),
                Align(
                  alignment: skipAlignment,
                  heightFactor: 1,
                  child: _Skip(player: player),
                ),
              ],
            ),
          ),
        ),
      ],
    ),
  );
}

class _Picture extends StatelessWidget {
  const _Picture({required this.player, required this.fit});

  final FilmPlayer player;
  final BoxFit fit;

  void _toggle() => switch (player.stage) {
    FilmStage.playing || FilmStage.ending => player.pause(),
    _ => player.play(),
  };

  @override
  Widget build(BuildContext context) {
    final picture = player.picture;
    final isReady = player.stage == FilmStage.ready;
    return Stack(
      fit: StackFit.expand,
      children: [
        if (picture != null)
          GestureDetector(
            // The same as the button at the top.
            excludeFromSemantics: true,
            onTap: _toggle,
            child: FittedBox(
              fit: fit,
              clipBehavior: Clip.hardEdge,
              child: SizedBox(
                width: 1000 * player.aspectRatio,
                height: 1000,
                child: ExcludeSemantics(child: picture),
              ),
            ),
          ),
        // A film's first picture is often an empty one.
        if (isReady && player.film.poster.isNotEmpty)
          IgnorePointer(
            child: Image.network(
              player.film.poster,
              fit: fit,
              excludeFromSemantics: true,
              errorBuilder: (_, _, _) => const SizedBox.shrink(),
            ),
          ),
        if (isReady)
          Center(
            child: FilledButton.icon(
              onPressed: player.play,
              icon: const Icon(LucideIcons.play),
              label: const Text('Play'),
            ),
          ),
        if (player.stage == FilmStage.loading || player.isWaiting)
          const Center(
            child: CircularProgressIndicator(
              color: Colors.white,
              backgroundColor: _backing,
              semanticsLabel: 'Loading the film',
            ),
          ),
      ],
    );
  }
}

class _Controls extends ConsumerWidget {
  const _Controls({
    required this.player,
    required this.onClose,
    required this.note,
  });

  final FilmPlayer player;
  final VoidCallback onClose;
  final String? note;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final hasCaptions = ref.watch(filmCaptionsProvider);
    Widget button(String tooltip, IconData icon, VoidCallback onPressed) =>
        IconButton(
          tooltip: tooltip,
          onPressed: onPressed,
          icon: Icon(icon),
          style: IconButton.styleFrom(
            foregroundColor: Colors.white,
            backgroundColor: _backing,
            minimumSize: const Size.square(AppSpacing.xl2),
          ),
        );
    return Padding(
      padding: const EdgeInsets.all(AppSpacing.sm),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: AppSpacing.sm,
        children: [
          button('Close practice', LucideIcons.x, onClose),
          Expanded(
            child: note == null
                ? const SizedBox.shrink()
                : Center(child: _Backed(note!)),
          ),
          if (player.stage != FilmStage.asking && player.film.captions != '')
            button(
              hasCaptions ? 'Turn captions off' : 'Turn captions on',
              hasCaptions ? LucideIcons.captions : LucideIcons.captionsOff,
              ref.read(filmCaptionsProvider.notifier).toggle,
            ),
          switch (player.stage) {
            FilmStage.playing || FilmStage.ending => button(
              'Pause',
              LucideIcons.pause,
              player.pause,
            ),
            FilmStage.paused => button('Play', LucideIcons.play, player.play),
            _ => const SizedBox.shrink(),
          },
        ],
      ),
    );
  }
}

/// White words on a dark ground.
class _Backed extends StatelessWidget {
  const _Backed(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: _backing,
      borderRadius: BorderRadius.circular(AppSpacing.rSm),
    ),
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      child: Text(
        text,
        textAlign: TextAlign.center,
        style: Theme.of(
          context,
        ).textTheme.bodyLarge?.copyWith(color: Colors.white),
      ),
    ),
  );
}

class _Caption extends ConsumerWidget {
  const _Caption({required this.player});

  final FilmPlayer player;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isShown =
        ref.watch(filmCaptionsProvider) &&
        player.caption.isNotEmpty &&
        player.stage != FilmStage.asking;
    return isShown ? _Backed(player.caption) : const SizedBox.shrink();
  }
}

class _Skip extends StatelessWidget {
  const _Skip({required this.player});

  final FilmPlayer player;

  @override
  Widget build(BuildContext context) => player.canSkip
      ? FilledButton(
          onPressed: player.skipToQuestion,
          style: FilledButton.styleFrom(
            foregroundColor: Colors.white,
            backgroundColor: _backing,
          ),
          child: const Text(
            'Skip to the question',
            textAlign: TextAlign.center,
          ),
        )
      : const SizedBox.shrink();
}

/// Lets what it is given come up from the bottom.
class _Rising extends StatelessWidget {
  const _Rising({required this.child});

  final Widget? child;

  @override
  Widget build(BuildContext context) => AnimatedSwitcher(
    duration: MediaQuery.disableAnimationsOf(context)
        ? Duration.zero
        : const Duration(milliseconds: 280),
    // What was there goes at once.
    reverseDuration: Duration.zero,
    switchInCurve: Curves.easeOutCubic,
    transitionBuilder: (child, animation) => SlideTransition(
      position: Tween(
        begin: const Offset(0, 1),
        end: Offset.zero,
      ).animate(animation),
      child: child,
    ),
    child: child ?? const SizedBox.shrink(),
  );
}

class _Sheet extends StatelessWidget {
  const _Sheet({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Material(
    color: context.studio.surface,
    clipBehavior: Clip.antiAlias,
    borderRadius: const BorderRadius.vertical(
      top: Radius.circular(AppSpacing.rXl),
    ),
    child: SafeArea(top: false, child: child),
  );
}
