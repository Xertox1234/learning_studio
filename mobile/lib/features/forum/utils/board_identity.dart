import 'package:flutter/widgets.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/theme/studio_theme.dart';
import '../models/forum_board.dart';

/// Accent tone of a board. Mirrors the web's `TileTone`; each maps to a Studio
/// accent token, so light mode gets the darkened accents automatically.
enum StudioTone {
  sage,
  pollen,
  bloom,
  orchid;

  Color colorOf(StudioTheme c) => switch (this) {
    StudioTone.sage => c.leaf,
    StudioTone.pollen => c.clay,
    StudioTone.bloom => c.berry,
    StudioTone.orchid => c.sky,
  };
}

/// Tone, icon and short chip label of a board.
class BoardIdentity {
  const BoardIdentity({
    required this.tone,
    required this.icon,
    required this.chipLabel,
    this.emoji,
  });

  final StudioTone tone;
  final IconData icon;
  final String chipLabel;

  /// Server-set emoji; when non-null it replaces [icon] in the tile.
  final String? emoji;
}

/// Port of `web/src/utils/hashString.ts`: 31x rolling hash over UTF-16 code
/// units, kept to 32-bit unsigned (`>>> 0`) so a slug lands in the same bucket
/// on both platforms.
int webHashString(String value) {
  var hash = 0;
  for (final unit in value.codeUnits) {
    hash = (hash * 31 + unit) & 0xFFFFFFFF;
  }
  return hash;
}

/// Deliberate identities for the starter boards; mirrors the website's
/// `frontend/src/forum/utils/forumTones.ts`.
const _boardIdentities = <String, BoardIdentity>{
  'general-discussion': BoardIdentity(
    tone: StudioTone.sage,
    icon: LucideIcons.messagesSquare,
    chipLabel: 'General',
  ),
  'python-help': BoardIdentity(
    tone: StudioTone.pollen,
    icon: LucideIcons.lifeBuoy,
    chipLabel: 'Help',
  ),
  'show-your-work': BoardIdentity(
    tone: StudioTone.orchid,
    icon: LucideIcons.rocket,
    chipLabel: 'Showcase',
  ),
};

/// Identity for [slug]; unknown slugs get the hash tone, a code icon and
/// [fallbackLabel] (or the slug) so third-party boards still render.
BoardIdentity boardIdentity(String slug, {String fallbackLabel = ''}) =>
    _boardIdentities[slug] ??
    BoardIdentity(
      tone: StudioTone.values[webHashString(slug) % StudioTone.values.length],
      icon: LucideIcons.code,
      chipLabel: fallbackLabel.isEmpty ? slug : fallbackLabel,
    );

/// Identity for [board]: the server's `colour` (exactly `sage`, `pollen`,
/// `bloom` or `orchid`) and non-empty `icon` emoji win; each falls back on its
/// own to the slug's identity. Never throws on an unknown colour name.
///
/// A forum still locked for the viewer (spec §7.4) keeps the slug's default
/// identity: its server icon and colour are ignored, as the web draws a
/// locked forum's tile. (The index row puts a lock in that tile.)
BoardIdentity boardIdentityOf(ForumBoard board) {
  final base = boardIdentity(board.slug, fallbackLabel: board.title);
  if (board.isLocked) return base;
  StudioTone? tone;
  for (final t in StudioTone.values) {
    if (t.name == board.colour) tone = t;
  }
  return BoardIdentity(
    tone: tone ?? base.tone,
    icon: base.icon,
    chipLabel: base.chipLabel,
    emoji: board.icon.isEmpty ? null : board.icon,
  );
}
