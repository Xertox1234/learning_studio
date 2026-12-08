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

  it('only draws tiles in the palette (green to blue)', () => {
    // DESIGN.md bans purple, orange, amber, burgundy and mauve, which leaves
    // roughly hues 100 to 235 on the wheel.
    for (let i = 0; i < 400; i++) {
      const hue = Number(/hsl\((\d+) /.exec(decode(specimenAvatar(`user${i}`)))?.[1]);
      expect(hue).toBeGreaterThanOrEqual(100);
      expect(hue).toBeLessThanOrEqual(235);
    }
  });
});
