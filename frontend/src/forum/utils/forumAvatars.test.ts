import { describe, expect, it } from 'vitest';
import { specimenAvatar } from './forumAvatars';

const decode = (uri: string) => decodeURIComponent(uri.replace('data:image/svg+xml,', ''));

describe('specimenAvatar', () => {
  it('draws the upper-cased first letter', () => {
    expect(decode(specimenAvatar('ada'))).toContain('>A</text>');
  });

  it('is the same for the same username and an SVG data URI', () => {
    expect(specimenAvatar('ada')).toBe(specimenAvatar('ada'));
    expect(specimenAvatar('ada')).toMatch(/^data:image\/svg\+xml,/);
  });

  it('never puts markup from the username into the image', () => {
    for (const name of ['<script>alert(1)</script>', '"><img src=x>', '&amp;', '', '   ']) {
      const svg = decode(specimenAvatar(name));
      expect(svg).toContain('>?</text>');
      expect(svg).not.toContain('script');
      expect(svg).not.toContain('img');
    }
  });
});
