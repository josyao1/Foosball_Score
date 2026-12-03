import { useMemo, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useStore } from '../lib/store';
import { useProfile } from '../lib/profile';
import { allPlayers, hasDistinctSides, matchesProfile, sidePlayers } from '../lib/participants';
import { playerPassports } from '../lib/players';
import { gameHighlights } from '../lib/records';
import { clock, creditedSide, score } from '../lib/stats';
import { otherSide, type Game, type Goal, type Side } from '../lib/types';
import { usePlayerAppearance } from '../lib/PlayerAppearanceContext';
import { personalResults } from './HomePersonal';
import { PlayerJersey } from './PlayerJersey';
import { GoalBall } from './GoalBall';

import './record-visual.css';

type BestKind = 'run' | 'comeback' | 'quickest';
export function RecordVisual({ kind, game, side }: { kind: BestKind; game: Game; side: Side }) {
  const h = gameHighlights(game);
  if (kind === 'run') {
    let best: Goal[] = [], current: Goal[] = [];
    for (const goal of h.goals) {
      current = creditedSide(goal) === side ? [...current, goal] : [];
      if (current.length > best.length) best = current;
    }
    return <div className="home-best-goal-trail" aria-hidden="true">{best.slice(0, 12).map(g => <GoalBall key={g.id} flags={g.flags} size={19}/>)}{best.length > 12 && <span>+{best.length - 12}</span>}</div>;
  }
  if (kind === 'comeback') {
    const moment = h.moments.comeback!;
    const scores = h.scores.slice(moment.start + 1);
    const differences = scores.map(s => s[side] - s[otherSide(side)]);
    const scale = Math.max(1, ...differences.map(Math.abs));
    const points = differences.map((d, i) => [6 + i * 100 / Math.max(1, differences.length - 1), 31 - d / scale * 23]);
    const path = points.map(([x, y], i) => i ? `H${x}V${y}` : `M${x},${y}`).join(' ');
    const start = scores[0], finish = scores.at(-1)!;
    return <div className="home-best-recovery" aria-hidden="true"><svg viewBox="0 0 112 62"><path className="home-best-baseline" d="M4 31H108"/><path className="home-best-recovery-line" d={path}/><circle cx={points.at(-1)![0]} cy={points.at(-1)![1]} r="3"/></svg><span>{start[side]}–{start[otherSide(side)]} → {finish[side]}–{finish[otherSide(side)]}</span></div>;
  }
  const seconds = h.totalMs / 1000 % 60;
  return <svg className="home-best-stopwatch" viewBox="0 0 90 100" aria-hidden="true">
    <path className="home-best-watch-case" d="M37 5H53M45 5V13M70 18L76 24"/>
    <circle className="home-best-watch-face" cx="45" cy="55" r="36"/>
    {Array.from({ length: 12 }, (_, i) => <path key={i} d="M45 24V28" transform={`rotate(${i * 30} 45 55)`}/>)}
    <path className="home-best-watch-hand" d="M45 55V32" transform={`rotate(${seconds * 6} 45 55)`}/>
    <circle cx="45" cy="55" r="3"/><text x="45" y="76" textAnchor="middle">PB</text>
  </svg>;
}

export function HomePersonalBests({ now }: { now: number }) {
  const { games, rivalries, players } = useStore(), profile = useProfile();
  const player = allPlayers(rivalries, players).find(p => matchesProfile(p, profile));
  const kit = usePlayerAppearance(player?.name ?? '');
  const bests = useMemo(() => {
    if (!player) return null;
    const eligible = rivalries.filter(r => !r.deleted_at && hasDistinctSides(r));
    const results = personalResults(games, eligible, player.id, now);
    const passport = playerPassports(results.map(r => r.game), eligible, players).find(p => p.key === player.id);
    return { passport, results };
  }, [games, rivalries, players, player?.id, now]);
  if (!player || !bests?.passport) return null;
  const { passport, results } = bests;
  const records = [
    { kind: 'run' as const, label: 'Biggest run', best: passport.bestRun, value: passport.bestRun?.value, unit: 'straight' },
    { kind: 'comeback' as const, label: 'Best comeback', best: passport.bestComeback, value: passport.bestComeback?.value, unit: `${passport.bestComeback?.value === 1 ? 'goal' : 'goals'} down` },
    { kind: 'quickest' as const, label: 'Quickest win', best: passport.quickestWin, value: passport.quickestWin ? clock(passport.quickestWin.value) : null, unit: '' },
  ];
  return <section className="home-personal-bests" aria-label="Your best games" style={{ '--best-color': kit.color } as CSSProperties}>
    <div className="home-bests-heading"><h2>Your best games</h2><span>All time</span></div>
    <div className="home-bests-records">{records.map(({ kind, label, best, value, unit }) => {
      const result = best && results.find(r => r.game.id === best.game.id)!;
      const scores = best && score(best.game.goals);
      const opponents = result && sidePlayers(result.rivalry, otherSide(result.side));
      const content = <>
        <div className="home-best-copy"><span className="home-best-label">{label}</span><strong>{value ?? '—'}{best && unit && <em>{unit}</em>}</strong>
          {result && scores && opponents ? <small className="home-best-match"><span className="home-best-opponents" aria-hidden="true">{opponents.map(p => <PlayerJersey key={p.id} name={p.name} decorative/>)}</span><span>{scores[result.side]}–{scores[otherSide(result.side)]} vs {opponents.map(p => p.name).join(' & ')}</span></small> : <small>No qualifying game yet</small>}
        </div>
        {result && best && <div className="home-best-art"><RecordVisual kind={kind} game={best.game} side={result.side}/></div>}
        {best && <ArrowUpRight className="home-best-arrow" size={15} aria-hidden="true"/>}
      </>;
      return best ? <Link key={kind} aria-label={`${label} ${value}${unit ? ` ${unit}` : ''}. ${scores![result!.side]}–${scores![otherSide(result!.side)]} vs ${opponents!.map(p => p.name).join(' & ')}`} className={`home-best-row home-best-${kind}`} to={`/game/${best.game.id}`}>{content}</Link> : <div key={kind} className="home-best-row">{content}</div>;
    })}</div>
  </section>;
}
