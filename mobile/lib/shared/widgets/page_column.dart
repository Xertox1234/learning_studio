import 'dart:math' as math;

import 'package:flutter/material.dart';

/// The widest a page of the app is drawn.
///
/// The pages are designed for a phone held upright. An iPad, an unfolded phone
/// and a phone on its side are wider than that, and a page stretched over them
/// has lines too long to read and buttons far from the thumb.
const double widestPage = 600;

/// Keeps [child] to [widestPage], in the middle of a wider screen, and tells
/// it that the screen is that wide.
///
/// Builds the same widgets at every width. A phone that is turned, or folded
/// open, then keeps the page it had, with what was typed into it.
class PageColumn extends StatelessWidget {
  /// A whole page: fills the height, on the page's own ground.
  const PageColumn({super.key, required this.child})
    : _isBar = false,
      color = null;

  /// A bar along an edge of the screen: as tall as [child], with [color]
  /// running on to both sides of the screen.
  const PageColumn.bar({super.key, required this.color, required this.child})
    : _isBar = true;

  final bool _isBar;

  /// What is drawn beside the column. The theme's ground when null.
  final Color? color;

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final width = math.min(widestPage, media.size.width);
    // What is beside the column, on each side.
    final beside = (media.size.width - width) / 2;
    // The column is clear of a notch or a rounded corner by as much as it is
    // moved in from the edge.
    EdgeInsets inColumn(EdgeInsets edges) => edges.copyWith(
      left: math.max(0, edges.left - beside),
      right: math.max(0, edges.right - beside),
    );
    return ColoredBox(
      color: color ?? Theme.of(context).scaffoldBackgroundColor,
      child: Align(
        alignment: Alignment.topCenter,
        heightFactor: _isBar ? 1 : null,
        child: SizedBox(
          width: width,
          height: _isBar ? null : double.infinity,
          child: MediaQuery(
            data: media.copyWith(
              size: Size(width, media.size.height),
              padding: inColumn(media.padding),
              viewPadding: inColumn(media.viewPadding),
              viewInsets: inColumn(media.viewInsets),
              systemGestureInsets: inColumn(media.systemGestureInsets),
            ),
            child: child,
          ),
        ),
      ),
    );
  }
}
