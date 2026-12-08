import { hashString } from './hashString';

/**
 * Host change (not in plant_id_community): the default avatar shown when a
 * user has none of their own. That project ships eight plant portraits in
 * /public/avatars/; this one draws the user's initial on a coloured tile
 * instead, so there is no image file to ship.
 *
 * Deterministic per username, so a given user looks the same everywhere
 * their posts appear. The function keeps its upstream name so the files that
 * call it stay identical to their source.
 */

// Green to blue only: DESIGN.md bans purple, orange, amber, burgundy and mauve.
const HUES = [199, 172, 212, 186, 152, 221, 230, 162];

export function specimenAvatar(username: string): string {
  const hue = HUES[hashString(username) % HUES.length];
  // Only a letter or digit is drawn; anything else becomes "?", so nothing a
  // user typed can end up as markup inside the image.
  const first = Array.from(username.trim())[0] ?? '';
  const initial = /^[\p{L}\p{N}]$/u.test(first) ? first.toUpperCase() : '?';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" fill="hsl(${hue} 55% 32%)"/>` +
    `<text x="32" y="33" fill="#fff" font-family="system-ui,sans-serif" font-size="30" ` +
    `font-weight="600" text-anchor="middle" dominant-baseline="central">${initial}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
