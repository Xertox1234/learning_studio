// Shared by themes.test.ts and themeInit.test.ts so the TS helper and the
// pre-paint script are held to the same table.
import type { ThemeName } from './themes'

export const RESOLVE_CASES: [string | null, boolean, ThemeName][] = [
  ['frost', true, 'frost'],
  ['graphite', false, 'graphite'],
  ['midnight', false, 'midnight'],
  ['light', true, 'frost'],
  ['dark', false, 'midnight'],
  ['blue', false, 'frost'],
  ['blue', true, 'midnight'],
  [null, true, 'midnight'],
  [null, false, 'frost'],
  ['', false, 'frost'],
  ['null', true, 'midnight'],
]
