import type { ReactNode } from 'react';
import './stat-podium.css';

export type PodiumEntry = { id: string; name: string; rank: number; value: string; portrait: ReactNode };

/** Competition ranks keep tied players on one step and skip the next place. */
export function StatPodium({ entries, compact = false, unit }: { entries: PodiumEntry[]; compact?: boolean; unit?: (value: string) => string }) {
  return <div className={`stat-podium${compact ? ' stat-podium-compact' : ''}`}>
    {[2,1,3].map(rank => {
      const group = entries.filter(row => row.rank === rank);
      if (compact && !group.length) return null;
      const limit = compact ? 4 : 3;
      return <div className="stat-podium-place" data-place={rank} key={rank}>
        <div className={`stat-podium-people${group.length > 1 ? ' is-tied' : ''}`} role={group.length ? 'group' : undefined} aria-label={group.length ? `${group.length > 1 ? 'Tied ' : ''}rank ${rank}: ${group.map(row=>row.name).join(', ')}` : undefined}>
          {group.slice(0,limit).map(row => <span className="stat-podium-person" key={row.id} title={row.name}>{row.portrait}<span>{row.name}</span></span>)}
          {group.length > limit && <span className="stat-podium-more" title={group.slice(limit).map(row=>row.name).join(', ')}>+{group.length-limit} tied</span>}
        </div>
        <div className={`stat-podium-step${group.length ? '' : ' is-empty'}`}>
          <strong className={(group[0]?.value.length ?? 0) >= 5 ? 'is-long' : undefined}>{group[0]?.value ?? '—'}</strong>
          {unit && group.length > 0 && <small>{unit(group[0].value)}</small>}
          <span className="stat-podium-rank">{group.length > 1 ? 'Tied ' : ''}{rank === 1 ? '1st' : rank === 2 ? '2nd' : '3rd'}</span>
        </div>
      </div>;
    })}
  </div>;
}
