import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/forum/forum_format.dart';
import 'package:learning_studio_mobile/features/forum/models/models.dart';
import 'package:learning_studio_mobile/features/forum/widgets/forum_mention_suggestions.dart';

import '../support/forum_test_support.dart';

void main() {
  test('a post is "just now" for its whole first minute', () {
    final at = DateTime(2026);
    String after(int seconds) =>
        forumRelativeTime(at, now: at.add(Duration(seconds: seconds)));
    expect([after(59), after(60)], ['just now', '1m']);
  });

  group('ForumPoll.fromJson (todo 341 wave 3)', () {
    test('parses the Poll.serialize shape', () {
      final poll = ForumPoll.fromJson({
        'id': 7,
        'question': 'How often do you water?',
        'closes_at': '2026-02-01T00:00:00Z',
        'is_closed': false,
        'max_choices': 2,
        'options': [
          {'id': 1, 'text': 'Weekly', 'order': 0, 'vote_count': 3},
          {'id': 2, 'text': 'When dry', 'order': 1, 'vote_count': 1},
        ],
        'total_votes': 4,
        'my_vote_option_ids': [2],
      });

      expect(poll.id, 7);
      expect(poll.question, 'How often do you water?');
      expect(poll.closesAt, isNotNull);
      expect(poll.isClosed, isFalse);
      expect(poll.maxChoices, 2);
      expect(poll.isMultiChoice, isTrue);
      expect(poll.options.map((o) => o.text), ['Weekly', 'When dry']);
      expect(poll.options.first.voteCount, 3);
      expect(poll.totalVotes, 4);
      expect(poll.myVoteOptionIds, [2]);
      expect(poll.hasVoted, isTrue);
      expect(poll.pendingOptionIds, isEmpty);
      expect(poll.isVoting, isFalse);
      expect(poll.percentFor(poll.options.first), 75);
    });

    test('a missing max_choices reads as single-choice, never unlimited', () {
      final poll = ForumPoll.fromJson({'id': 1, 'question': 'q'});
      expect(poll.maxChoices, 1);
      expect(poll.isMultiChoice, isFalse);
      expect(poll.hasVoted, isFalse);
      expect(poll.percentFor(pollOption(id: 1)), 0);
    });

    test('copyWith only touches the client-side pending marker', () {
      final base = poll(totalVotes: 3);
      final pending = base.copyWith(pendingOptionIds: [2]);
      expect(pending.isVoting, isTrue);
      expect(pending.totalVotes, 3);
      expect(pending.myVoteOptionIds, isEmpty);
      expect(pending.copyWith(pendingOptionIds: const []).isVoting, isFalse);
    });
  });

  group('ForumTopicDetail carries the poll', () {
    test('parses the poll when present', () {
      final detail = ForumTopicDetail.fromJson({
        'id': 10,
        'title': 't',
        'board': {'id': 1, 'slug': 'g', 'title': 'G'},
        'author': {'username': 'alice'},
        'poll': {
          'id': 1,
          'question': 'q',
          'options': [],
          'total_votes': 0,
          'my_vote_option_ids': [],
        },
      });
      expect(detail.poll?.question, 'q');

      // copyWith keeps it unless given another.
      final bookmarked = detail.copyWith(isBookmarked: true);
      expect(bookmarked.poll?.id, 1);
      final voted = detail.copyWith(poll: poll(id: 99));
      expect(voted.poll?.id, 99);
    });

    test('null for a topic without one', () {
      final detail = ForumTopicDetail.fromJson({'id': 10, 'poll': null});
      expect(detail.poll, isNull);
    });
  });

  group('ForumMyStats / ForumBadge / ForumProfile.badges (wave 4)', () {
    test('ForumMyStats.fromJson parses the ME_STATS_SCHEMA shape', () {
      final stats = ForumMyStats.fromJson({
        'posts': 12,
        'solutions_accepted': 3,
        'streak_days': 2,
        'badges': [
          {
            'slug': 'early-bird',
            'name': 'Early Bird',
            'description': 'Joined in the first season',
            'awarded_at': '2026-01-05T00:00:00Z',
          },
        ],
      });
      expect(stats.posts, 12);
      expect(stats.solutionsAccepted, 3);
      expect(stats.streakDays, 2);
      expect(stats.badges.single.slug, 'early-bird');
      expect(stats.badges.single.awardedAt, isNotNull);
    });

    test('ForumProfile parses badges and keeps them through a block', () {
      final p = profile(
        username: 'alice',
        badges: [badgeJson(name: 'Botanist')],
      );
      expect(p.badges.single.name, 'Botanist');
      expect(p.withBlocked(true).badges.single.name, 'Botanist');
    });
  });

  group('ForumMentionUser / ForumExpert', () {
    test('mention row falls back to the username as display name', () {
      final u = ForumMentionUser.fromJson({'username': 'alice'});
      expect(u.displayName, 'alice');
      final v = ForumMentionUser.fromJson({
        'username': 'bob',
        'display_name': 'Bob B',
      });
      expect(v.displayName, 'Bob B');
    });

    test('expert row is the author shape plus online', () {
      final e = ForumExpert.fromJson({
        'username': 'sage',
        'display_name': 'Sage',
        'trust_level': 4,
        'online': true,
      });
      expect(e.author.username, 'sage');
      expect(e.author.trustLevel, 4);
      expect(e.online, isTrue);
      expect(ForumExpert.fromJson({'username': 'x'}).online, isFalse);
    });
  });

  group('forumBodyPlainText', () {
    test('flattens headings, paragraph HTML and code; drops the rest', () {
      final text = forumBodyPlainText([
        const HeadingBlock('Title'),
        const ParagraphBlock(
          'a <strong>bold</strong> line<br>second &amp; third',
        ),
        const QuoteBlock('nested quote'),
        const PostQuoteBlock(
          text: 'nested post quote',
          postId: 5,
          available: true,
        ),
        const ForumImageBlock(id: 1, url: 'u', alt: 'a'),
        const DeletedImageBlock(),
        const EmbedBlock(url: 'https://youtu.be/x'),
        const UnknownBlock('mystery'),
        const CodeBlock(code: 'print(1)', language: 'dart'),
      ]);
      expect(text, 'Title\n\na bold line\nsecond & third\n\nprint(1)');
      expect(text, isNot(contains('nested quote')));
      expect(text, isNot(contains('nested post quote')));
    });

    test('list items become lines', () {
      expect(
        forumBodyPlainText(const [
          ParagraphBlock('<ul><li>one</li><li>two</li></ul>'),
        ]),
        'one\ntwo',
      );
    });
  });

  group('forumQuoteDraft (todo 342)', () {
    test('keys the excerpt to the post id and carries the author name '
        'separately — never as a "wrote:" line in the text', () {
      final draft = forumQuoteDraft(
        post(
          id: 2,
          authorOverride: author(username: 'bob', displayName: 'Bob B'),
          body: const [ParagraphBlock('Water it less.')],
        ),
      )!;
      expect(draft.postId, 2);
      expect(draft.text, 'Water it less.');
      expect(draft.authorName, 'Bob B');
      // The server resolves the attribution from the id; a name in the text
      // would only feed its mention scanner (todo 341 waves 3+4 review).
      expect(draft.text, isNot(contains('wrote')));
      expect(draft.text, isNot(contains('@')));
    });

    test('caps the excerpt and marks the cut', () {
      final long = 'x' * (forumQuoteMaxChars + 50);
      final draft = forumQuoteDraft(post(body: [ParagraphBlock(long)]))!;
      expect(draft.text.endsWith('…'), isTrue);
      expect(draft.text.length, forumQuoteMaxChars + 1);
    });

    // Audit 2026-11-24 F3: the server refuses a quote whose text is not a
    // contiguous part of the quoted post's plain text.
    String normalized(String text) =>
        text.replaceAll(RegExp(r'\s+'), ' ').trim();
    String withoutMark(String text) => text.endsWith('…')
        ? normalized(text.substring(0, text.length - 1))
        : normalized(text);

    test('every block boundary is whitespace, nested lists included', () {
      const html =
          '<p>Use:</p><ul><li>loam<ul><li>peat</li></ul></li>'
          '<li>sand &amp; grit</li></ul>Then<ol><li>wa<b>ter</b></li></ol>'
          'done<br/>end';
      final draft = forumQuoteDraft(post(body: const [ParagraphBlock(html)]))!;
      expect(
        normalized(draft.text),
        'Use: loam peat sand & grit Then water done end',
      );
    });

    test('never joins text across a skipped text-bearing block', () {
      for (final between in const <ForumBodyBlock>[
        QuoteBlock('someone else'),
        PostQuoteBlock(text: 'someone else', postId: 5, available: true),
        EmbedBlock(url: 'https://youtu.be/x'),
        LinkPreviewBlock(
          url: 'https://example.com',
          title: 'someone else',
          description: '',
          siteName: '',
          domain: 'example.com',
          imageUrl: '',
        ),
        UnknownBlock('mystery'),
      ]) {
        final draft = forumQuoteDraft(
          post(
            body: [
              between,
              const HeadingBlock('First'),
              const ParagraphBlock('<p>part</p>'),
              between,
              const ParagraphBlock('<p>second part</p>'),
            ],
          ),
        )!;
        expect(draft.text, 'First\n\npart…', reason: '${between.runtimeType}');
      }
    });

    test('an image between paragraphs does not end the excerpt', () {
      final draft = forumQuoteDraft(
        post(
          body: const [
            ParagraphBlock('one'),
            ForumImageBlock(id: 1, url: 'u', alt: 'a'),
            ParagraphBlock('two'),
          ],
        ),
      )!;
      expect(draft.text, 'one\n\ntwo');
    });

    test('a cut never splits a surrogate pair', () {
      final source = '${'x' * (forumQuoteMaxChars - 1)}🌱 tail';
      final draft = forumQuoteDraft(post(body: [ParagraphBlock(source)]))!;
      expect(draft.text, '${'x' * (forumQuoteMaxChars - 1)}…');
      expect(source, contains(withoutMark(draft.text)));
    });

    test('a cut never splits an emoji made of several code points (F25)', () {
      // A flag is two regional indicators; a skin-tone thumbs-up is a base
      // plus a modifier. Neither half alone is the emoji that was posted.
      for (final emoji in const ['🇨🇦', '👍🏽']) {
        final lead = 'x' * (forumQuoteMaxChars - 2);
        final draft = forumQuoteDraft(
          post(body: [ParagraphBlock('$lead$emoji tail')]),
        )!;
        expect(draft.text, '$lead…', reason: emoji);
      }
    });

    test('keeps literal marker characters and escaped markup as typed', () {
      final draft = forumQuoteDraft(
        post(body: const [ParagraphBlock('2 * 3 * 4 _x_ &lt;p&gt;')]),
      )!;
      expect(draft.text, '2 * 3 * 4 _x_ <p>');
    });

    test('is null for a post with nothing quotable', () {
      expect(
        forumQuoteDraft(
          post(
            body: const [ForumImageBlock(id: 1, url: 'u', alt: '')],
          ),
        ),
        isNull,
      );
    });
  });

  group('mentionFragmentAt / insertMention (wave 4)', () {
    TextEditingValue at(String text, int caret) => TextEditingValue(
      text: text,
      selection: TextSelection.collapsed(offset: caret),
    );

    test('finds the @word under the caret', () {
      final f = mentionFragmentAt(at('hi @al', 6));
      expect(f, isNotNull);
      expect(f!.prefix, 'al');
      expect(f.start, 3);
      expect(f.end, 6);
    });

    test('the span runs to the end of the word when the caret is inside', () {
      final f = mentionFragmentAt(at('@alice rocks', 3))!;
      expect(f.prefix, 'al');
      expect(f.start, 0);
      expect(f.end, 6);
    });

    test('an email is not a mention, and a bare @ has no prefix yet', () {
      expect(mentionFragmentAt(at('me@gmail', 8)), isNull);
      expect(mentionFragmentAt(at('hi @', 4)), isNull);
      expect(mentionFragmentAt(at('done @al ', 9)), isNull);
      expect(
        mentionFragmentAt(
          const TextEditingValue(
            text: '@al',
            selection: TextSelection(baseOffset: 0, extentOffset: 3),
          ),
        ),
        isNull,
      );
    });

    test('insertMention replaces the fragment and parks the caret after '
        'the trailing space', () {
      final value = insertMention(
        at('hi @al there', 6),
        start: 3,
        end: 6,
        username: 'alice',
      );
      expect(value.text, 'hi @alice  there');
      expect(value.selection.baseOffset, 'hi @alice '.length);
      expect(value.selection.isCollapsed, isTrue);
      expect(value.composing, TextRange.empty);
    });
  });
}
