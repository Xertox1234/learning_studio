import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../services/api_service.dart';
import '../models/play.dart';
import '../services/play_service.dart';

/// Starts rounds, one at a time, for a widget that shows which is starting.
mixin RoundStarter<T extends ConsumerStatefulWidget> on ConsumerState<T> {
  /// What is being started now.
  PlayActivity? starting;

  /// Null when it failed, which the learner has then been told, or when
  /// something else is being started.
  Future<PlayStart?> startRound(PlayActivity activity, String subject) async {
    if (starting != null) return null;
    setState(() => starting = activity);
    // Why the last try failed would cover the round's buttons.
    final messenger = ScaffoldMessenger.of(context)..removeCurrentSnackBar();
    try {
      return await ref.read(roundProgressProvider).start(activity, subject);
    } catch (error) {
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            error is ApiException
                ? error.message
                : 'Something went wrong. Please try again.',
          ),
        ),
      );
      return null;
    } finally {
      if (mounted) setState(() => starting = null);
    }
  }
}
