import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:learning_studio_mobile/core/theme/app_theme.dart';
import 'package:learning_studio_mobile/core/theme/studio_theme.dart';
import 'package:learning_studio_mobile/features/forum/models/forum_board.dart';
import 'package:learning_studio_mobile/features/forum/utils/board_identity.dart';

void main() {
  group('boardIdentity map', () {
    for (final (slug, tone, icon, label) in [
      (
        'general-discussion',
        StudioTone.sage,
        LucideIcons.messagesSquare,
        'General',
      ),
      ('python-help', StudioTone.pollen, LucideIcons.lifeBuoy, 'Help'),
      ('show-your-work', StudioTone.orchid, LucideIcons.rocket, 'Showcase'),
    ]) {
      test(slug, () {
        final id = boardIdentity(slug, fallbackLabel: 'ignored');
        expect(id.tone, tone);
        expect(id.icon, icon);
        expect(id.chipLabel, label);
      });
    }
  });

  group('webHashString matches the website', () {
    test('known values', () {
      expect(webHashString('general'), 4214819048);
      expect(webHashString('off-topic'), 343965521);
      expect(webHashString('houseplants'), 2051170952);
      expect(webHashString(''), 0);
    });
  });

  group('fallback', () {
    test('hash tone, code icon', () {
      expect(boardIdentity('general').tone, StudioTone.sage);
      expect(boardIdentity('off-topic').tone, StudioTone.pollen);
      expect(boardIdentity('general').icon, LucideIcons.code);
    });
    test('label uses fallbackLabel, else slug', () {
      expect(
        boardIdentity('general', fallbackLabel: 'General').chipLabel,
        'General',
      );
      expect(boardIdentity('general').chipLabel, 'general');
    });
  });

  group('StudioTone.colorOf', () {
    for (final b in Brightness.values) {
      test('maps to the accent tokens (${b.name})', () {
        final c = AppTheme.build(b, AppDensity.cozy).extension<StudioTheme>()!;
        expect(StudioTone.sage.colorOf(c), c.leaf);
        expect(StudioTone.pollen.colorOf(c), c.clay);
        expect(StudioTone.bloom.colorOf(c), c.berry);
        expect(StudioTone.orchid.colorOf(c), c.sky);
      });
    }
  });

  group('boardIdentityOf', () {
    ForumBoard board({
      String slug = 'x',
      String icon = '',
      String colour = '',
    }) => ForumBoard(
      id: 1,
      title: 'T',
      slug: slug,
      description: '',
      topicCount: 0,
      postCount: 0,
      icon: icon,
      colour: colour,
    );

    test('server colour and icon win', () {
      final i = boardIdentityOf(
        board(slug: 'python-help', icon: '🐍', colour: 'orchid'),
      );
      expect(i.tone, StudioTone.orchid);
      expect(i.emoji, '🐍');
    });
    test('each falls back on its own', () {
      final i = boardIdentityOf(board(slug: 'python-help', colour: 'orchid'));
      expect(i.emoji, isNull);
      expect(i.icon, LucideIcons.lifeBuoy);
      expect(i.tone, StudioTone.orchid);
      final j = boardIdentityOf(board(slug: 'python-help', icon: '🐍'));
      expect(j.emoji, '🐍');
      expect(j.tone, StudioTone.pollen);
    });
    test('unknown colour name falls back to the slug tone', () {
      for (final c in ['teal', 'Sage', ' sage', 'SAGE']) {
        expect(
          boardIdentityOf(board(slug: 'python-help', colour: c)).tone,
          StudioTone.pollen,
          reason: c,
        );
      }
    });
  });
}
