import type { LucideIcon } from 'lucide-react';
import { Code, LifeBuoy, MessagesSquare, Rocket } from 'lucide-react';
import type { TileTone } from '../components/ui/Tile';
import { hashString } from './hashString';

const TONES: TileTone[] = ['sage', 'pollen', 'bloom', 'orchid'];

interface BoardIdentity {
  tone: TileTone;
  Icon: LucideIcon;
  chipLabel: string;
}

/**
 * Deliberate identities for this project's starter boards (the slugs in
 * apps/forum_host/management/commands/seed_default_forum.py): tone, icon and
 * short chip label. A board with any other slug falls back to a tone derived
 * from its slug and a generic icon.
 */
const BOARD_IDENTITY: Record<string, BoardIdentity> = {
  'general-discussion': { tone: 'sage', Icon: MessagesSquare, chipLabel: 'General' },
  'python-help': { tone: 'pollen', Icon: LifeBuoy, chipLabel: 'Help' },
  'show-your-work': { tone: 'orchid', Icon: Rocket, chipLabel: 'Showcase' },
};

export function boardIdentity(slug: string, fallbackLabel = ''): BoardIdentity {
  return (
    BOARD_IDENTITY[slug] ?? {
      tone: TONES[hashString(slug) % TONES.length],
      Icon: Code,
      chipLabel: fallbackLabel || slug,
    }
  );
}

/** Deterministic accent tone per board slug (map first, hash fallback). */
export function boardTone(slug: string): TileTone {
  return boardIdentity(slug).tone;
}
