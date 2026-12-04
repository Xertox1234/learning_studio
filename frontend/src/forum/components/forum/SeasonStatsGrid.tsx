import { Check, Flame, MessagesSquare } from 'lucide-react';
import StatCard from '../ui/StatCard';
import type { ForumMyStats } from '@forum/types';

interface SeasonStatsGridProps {
  stats: ForumMyStats;
  /** Extra classes on the grid wrapper — callers own their own vertical rhythm. */
  className?: string;
}

/**
 * The signed-in reader's own numbers from `GET me/stats/`: three cards.
 *
 * plant_id_community's version has a fourth card for plant identifications
 * and the badge they count towards. This site has no identifications, so the
 * card is left out here.
 *
 * Extracted from CategoryListPage (todo 300) when HomePage grew the same row
 * (todo 315) — the cards' tone/label/sublabel rules are the presentation of
 * one API shape, so they live in one place rather than being copied per page.
 * Callers own the heading and the wrapper margin; this renders only the grid.
 */
export default function SeasonStatsGrid({ stats, className = '' }: SeasonStatsGridProps) {
  return (
    <div className={`grid grid-cols-1 gap-4 sm:grid-cols-3 ${className}`.trim()}>
      <StatCard
        icon={<MessagesSquare className="h-4 w-4" aria-hidden="true" />}
        value={stats.posts}
        label="Posts"
        sublabel="all time"
        tone="pollen"
      />
      <StatCard
        icon={<Check className="h-4 w-4" aria-hidden="true" />}
        value={stats.solutions_accepted}
        label="Solutions"
        sublabel="accepted answers"
        tone="bloom"
      />
      <StatCard
        icon={<Flame className="h-4 w-4" aria-hidden="true" />}
        value={stats.streak_days}
        label="Day streak"
        sublabel={
          stats.streak_days === 0
            ? 'Post to start a streak'
            : stats.streak_days === 1
              ? 'day in a row'
              : 'days in a row'
        }
        tone="orchid"
      />
    </div>
  );
}
