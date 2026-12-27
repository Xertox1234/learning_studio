import 'package:flutter/material.dart';

import '../../core/constants/app_brand.dart';

/// The Learning Studio mark: a code prompt on a slate tile.
///
/// The same drawing as the website's `frontend/public/favicon.svg` and the app
/// icon. Its colours are the logo's own, not theme tokens, so it looks the same
/// in every theme.
class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.size = 34});

  final double size;

  @override
  Widget build(BuildContext context) => Semantics(
    label: AppBrand.name,
    image: true,
    child: CustomPaint(
      size: Size.square(size),
      painter: const _BrandMarkPainter(),
    ),
  );
}

class _BrandMarkPainter extends CustomPainter {
  const _BrandMarkPainter();

  static const _tile = Color(0xFF1E293B);
  static const _chevron = Color(0xFF38BDF8);
  static const _cursor = Color(0xFFFACC15);

  @override
  void paint(Canvas canvas, Size size) {
    // Coordinates below are the SVG's, which is 32 units square.
    canvas.scale(size.width / 32, size.height / 32);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTWH(0, 0, 32, 32),
        const Radius.circular(7),
      ),
      Paint()..color = _tile,
    );
    final stroke = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    canvas.drawPath(
      Path()
        ..moveTo(8, 10)
        ..lineTo(15, 16)
        ..lineTo(8, 22),
      stroke..color = _chevron,
    );
    canvas.drawLine(
      const Offset(17, 22),
      const Offset(24, 22),
      stroke..color = _cursor,
    );
  }

  @override
  bool shouldRepaint(_BrandMarkPainter oldDelegate) => false;
}
