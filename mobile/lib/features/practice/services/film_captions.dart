import 'package:flutter/services.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final filmCaptionsProvider = NotifierProvider<FilmCaptions, bool>(
  FilmCaptions.new,
);

/// Whether films show captions: as the phone is set, until the learner chooses.
/// The choice lasts while the app is open.
class FilmCaptions extends Notifier<bool> {
  static const _phone = MethodChannel('learning_studio/captions');

  bool _isChosen = false;

  @override
  bool build() => false;

  /// Asks the phone, for each film: its setting can have changed.
  Future<void> ask() async {
    if (_isChosen) return;
    var isOn = false;
    try {
      isOn = await _phone.invokeMethod<bool>('enabled') ?? false;
    } catch (error) {
      debugPrint('[PRACTICE] The caption setting was not read: $error');
    }
    if (ref.mounted && !_isChosen) state = isOn;
  }

  void toggle() {
    _isChosen = true;
    state = !state;
  }
}
