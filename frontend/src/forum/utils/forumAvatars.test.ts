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

  it('keeps the white initial readable (4.5:1) on every tile', () => {
    const lum = (h: number, sPct: number, lPct: number): number => {
      const s = sPct / 100;
      const l = lPct / 100;
      const f = (n: number) => {
        const k = (n + h / 30) % 12;
        const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(0) + 0.7152 * f(8) + 0.0722 * f(4);
    };
    for (let i = 0; i < 400; i++) {
      const m = /hsl\((\d+) (\d+)% (\d+)%\)/.exec(decode(specimenAvatar(`user${i}`)));
      if (!m) throw new Error('no colour in avatar');
      const ratio = 1.05 / (lum(Number(m[1]), Number(m[2]), Number(m[3])) + 0.05);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
  });
});

