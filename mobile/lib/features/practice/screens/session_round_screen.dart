import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/constants/app_spacing.dart';
import '../../../shared/widgets/page_column.dart';
import '../models/play.dart';
import '../services/play_service.dart';
import '../services/play_sounds.dart';
import '../services/session_page.dart';
import '../widgets/practice_parts.dart';
import '../widgets/question_view.dart';
import 'round_screen.dart' show OnRoundFinished;

enum _Stage { loading, playing, failed, saving }

/// A round's session: a page of our own site plays it over the whole screen,
/// and this keeps what the page says about it.
class SessionRoundScreen extends ConsumerStatefulWidget {
  const SessionRoundScreen({
    super.key,
    required this.round,
    required this.leftBefore,
    required this.finishFirst,
    required this.onClose,
    required this.onFinished,
  });

  final PlayRound round;

  /// The free rounds left before this one is finished.
  final int? leftBefore;

  /// It is not the round that was asked for.
  final bool finishFirst;
  final VoidCallback onClose;
  final OnRoundFinished onFinished;

  @override
  ConsumerState<SessionRoundScreen> createState() => _SessionRoundScreenState();
}

class _SessionRoundScreenState extends ConsumerState<SessionRoundScreen> {
  static const _longestLoad = Duration(seconds: 15);

  /// How long "Finish this one first" stands there at least.
  static const _readingTime = Duration(seconds: 2);

  PlayRound get _round => widget.round;

  late final AppLifecycleListener _app;
  SessionPage? _page;
  StreamSubscription<PageMessage>? _messages;
  Timer? _patience;
  _Stage _stage = _Stage.loading;
  late int _solved = _round.solved;
  late int _firstTime = _round.firstTime;
  late Future<bool> _sound = readSessionSound();

  /// Runs while "Finish this one first" is being read.
  Timer? _reading;
  bool _isOpen = false;

  /// The report that the last part is done.
  Future<int?>? _finishing;
  bool _isFinished = false;

  @override
  void initState() {
    super.initState();
    // The page is made for an upright phone, and a phone on its side is too
    // low for it. An iPad and a wide Android screen (600 or more) do not obey
    // this and can still turn. The page keeps itself to the middle of them,
    // and is a tight fit where one is under about 750 high.
    SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
    _app = AppLifecycleListener(
      onStateChange: (state) {
        if (state != AppLifecycleState.resumed) _page?.pause();
      },
    );
    if (widget.finishFirst) _reading = Timer(_readingTime, _show);
    _load();
  }

  @override
  void dispose() {
    _reading?.cancel();
    _leavePage();
    _app.dispose();
    SystemChrome.setPreferredOrientations([]);
    super.dispose();
  }

  void _load() {
    _leavePage();
    final page = _page = ref.read(sessionPageProvider)();
    _messages = page.messages.listen(_onMessage);
    _patience = Timer(_longestLoad, _fail);
    _stage = _Stage.loading;
    _isOpen = false;
  }

  void _leavePage() {
    _patience?.cancel();
    _messages?.cancel();
    _page?.dispose();
    _page = null;
  }

  void _onMessage(PageMessage message) {
    switch (message) {
      case PageReady():
        unawaited(_open(_page!));
      case PagePart(:final solved, :final firstTime):
        _onPart(solved, firstTime);
      case PageFinished():
        unawaited(_finish());
      case PageClosed():
        _finishing == null ? widget.onClose() : unawaited(_finish());
      case PageSound(:final on):
        _sound = Future.value(on);
        unawaited(saveSessionSound(on));
      case PageFailed():
        _fail();
    }
  }

  Future<void> _open(SessionPage page) async {
    final sound = await _sound;
    if (!mounted || page != _page) return;
    final edges = MediaQuery.viewPaddingOf(context);
    page.open({
      'version': sessionPageVersion,
      'session': _round.session,
      'solved': _solved,
      'firstTime': _firstTime,
      'sound': sound,
      // A web view follows neither by itself.
      'textScale': MediaQuery.textScalerOf(context).scale(16) / 16,
      'insets': {'top': edges.top, 'bottom': edges.bottom},
    });
    _patience?.cancel();
    _isOpen = true;
    _show();
  }

  /// Takes the curtain away, once the page is there and the note is read.
  void _show() {
    if (_stage != _Stage.loading || !_isOpen) return;
    if (_reading?.isActive ?? false) return;
    setState(() => _stage = _Stage.playing);
  }

  void _onPart(int solved, int firstTime) {
    if (solved <= _solved || solved > _round.length) return;
    if (firstTime < _firstTime || firstTime > solved) return;
    _solved = solved;
    _firstTime = firstTime;
    final report = _report();
    if (solved == _round.length) _finishing = report;
  }

  Future<int?> _report() => ref
      .read(roundProgressProvider)
      .report(
        _round,
        solved: _solved,
        firstTime: _firstTime,
        leftBefore: widget.leftBefore,
      );

  Future<void> _finish() async {
    final finishing = _finishing;
    if (finishing == null || _isFinished) return;
    _isFinished = true;
    setState(() {
      _leavePage();
      _stage = _Stage.saving;
    });
    final left = await finishing;
    if (mounted) widget.onFinished(roundTitle(_firstTime, _round.length), left);
  }

  void _fail() {
    // With the last part done there is nothing to try again.
    if (_finishing != null) return unawaited(_finish());
    setState(() {
      _leavePage();
      _stage = _Stage.failed;
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_stage == _Stage.failed) return _failed();
    final page = _page;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: sessionDark,
        // The page keeps its own buttons clear of the edges.
        body: Stack(
          fit: StackFit.expand,
          children: [
            if (page != null)
              ExcludeSemantics(
                excluding: _stage != _Stage.playing,
                child: page.view,
              ),
            if (_stage != _Stage.playing) _curtain(),
          ],
        ),
      ),
    );
  }

  /// Stands before the page until it is ready, and after it has ended.
  Widget _curtain() {
    final isSaving = _stage == _Stage.saving;
    return ColoredBox(
      color: sessionDark,
      child: SafeArea(
        child: Stack(
          children: [
            Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                spacing: AppSpacing.md,
                children: [
                  CircularProgressIndicator(
                    color: Colors.white,
                    semanticsLabel: isSaving
                        ? 'Saving your round'
                        : 'Opening your practice',
                  ),
                  if (widget.finishFirst && !isSaving)
                    Text(
                      'Finish this one first',
                      style: Theme.of(
                        context,
                      ).textTheme.bodyLarge?.copyWith(color: Colors.white),
                      textAlign: TextAlign.center,
                    ),
                ],
              ),
            ),
            if (!isSaving)
              Align(
                alignment: Alignment.topLeft,
                child: IconButton(
                  tooltip: 'Close practice',
                  onPressed: widget.onClose,
                  color: Colors.white,
                  icon: const Icon(LucideIcons.x),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _failed() => PageColumn(
    child: PracticePage(
      onClose: widget.onClose,
      child: CentredScroll(
        child: PracticeMessage(
          title: 'This could not be opened',
          action: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: AppSpacing.sm,
            children: [
              FilledButton(
                onPressed: () => setState(_load),
                child: const Text('Try again'),
              ),
              OutlinedButton(
                onPressed: widget.onClose,
                child: const Text('Close'),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
