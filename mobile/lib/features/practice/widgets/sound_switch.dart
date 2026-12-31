import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../services/play_sounds.dart';

/// Turns the sound effects on and off, at the top of a question.
class SoundSwitch extends ConsumerWidget {
  const SoundSwitch({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final on = ref.watch(soundSettingProvider);
    // The sounds load while the question is being read.
    if (on) ref.watch(soundPlayerProvider);
    return IconButton(
      tooltip: on ? 'Turn sound effects off' : 'Turn sound effects on',
      onPressed: () => ref.read(soundSettingProvider.notifier).setEnabled(!on),
      icon: Icon(on ? LucideIcons.volume2 : LucideIcons.volumeX),
    );
  }
}
