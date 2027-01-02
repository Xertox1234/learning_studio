import 'package:flutter/material.dart';

/// Lets [child] see the iPhone's Reduce Motion as
/// [MediaQueryData.disableAnimations], which the app's widgets ask. Flutter
/// itself fills that in on Android only.
class ReducedMotion extends StatefulWidget {
  const ReducedMotion({super.key, required this.child});

  final Widget child;

  @override
  State<ReducedMotion> createState() => _ReducedMotionState();
}

class _ReducedMotionState extends State<ReducedMotion>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAccessibilityFeatures() => setState(() {});

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final features = View.of(context).platformDispatcher.accessibilityFeatures;
    return MediaQuery(
      data: media.copyWith(
        disableAnimations: media.disableAnimations || features.reduceMotion,
      ),
      child: widget.child,
    );
  }
}
