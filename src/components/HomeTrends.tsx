import { useId, useMemo, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useStore } from '../lib/store';
import { useProfile } from '../lib/profile';
import { allPlayers, matchesProfile } from '../lib/participants';
import { usePlayerAppearance } from '../lib/PlayerAppearanceContext';
import { personalTrends, TREND_RUNGS, TREND_RUNG_NAMES } from '../lib/personalTrends';
import './home-trends.css';

export function RungStrip({current}:{current:Pick<ReturnType<typeof personalTrends>['current'],'rungs'|'goals'>}) {
  return <div className="home-rung-strip" aria-hidden="true">{TREND_RUNGS.map((rung, i) => <i key={rung} data-rung={i} style={{ width: `${current.goals ? current.rungs[rung] / current.goals * 100 : 0}%` }}/>)}</div>;
}

export function TrendComparison({ wide, values, previous, current, reference, label, digits, domain, unit, perGame }: { domain?:readonly [number,number]; perGame?:boolean; unit?:string; wide?:boolean; values: (number | null)[]; previous: number | null; current: number | null; reference?: number; label: string; digits: number }) {
  const fillId = useId();
  if (current === null) return <div className="home-trend-chart-empty">No recorded data</div>;
  const latest = Number(current.toFixed(digits));
  const prior = previous === null ? null : Number(previous.toFixed(digits));
  const rounded = values.map(v => v === null ? null : Number(v.toFixed(digits)));
  const max = domain?.[1] ?? (reference !== undefined ? 100 : Math.max(0.1, ...rounded.map(v => v ?? 0)) * 1.15);
  const min = domain?.[0] ?? 0;
  const y = (value: number) => 49 - (value-min) / (max-min) * 36;
  const points = rounded.map((value, i) => value === null ? null : { x: rounded.length === 1 ? 56 : 7 + i * 98 / (rounded.length - 1), y: y(value), value });
  type Point = NonNullable<typeof points[number]>;
  const segments: Point[][] = [];
  let segment: Point[] = [];
  for (const point of points) {
    if (point) segment.push(point);
    else if (segment.length) { segments.push(segment); segment = []; }
  }
  if (segment.length) segments.push(segment);
  const curve = (group: Point[]) => group.map((p, i) => {
    if (!i) return `M${p.x} ${p.y}`;
    const before = group[i - 1], midpoint = (before.x + p.x) / 2;
    return `C${midpoint} ${before.y} ${midpoint} ${p.y} ${p.x} ${p.y}`;
  }).join(' ');
  const final = points.at(-1);
  return <svg className="home-trend-spark" preserveAspectRatio={wide ? "none" : undefined} viewBox="0 0 112 62" role="img" aria-label={`${label}: ${prior === null ? '' : `${perGame?'previous':'previous five'} ${prior}, `}current ${latest}`}>
    <title>{perGame?label+' by game':'Rolling five-game averages'}</title>
    <defs><linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".22"/><stop offset="100%" stopColor="currentColor" stopOpacity=".02"/></linearGradient></defs>
    {segments.filter(group => group.length > 1).map((group, i) => <path key={`fill-${i}`} className="home-trend-area" style={{ fill: `url(#${fillId})` }} d={`${curve(group)}L${group.at(-1)!.x} 51L${group[0].x} 51Z`}/>)}
    <path className="home-trend-axis" d="M4 51H108"/>
    {reference !== undefined && <path className="home-trend-reference" d={`M4 ${y(reference)}H108`}/>}
    {segments.map((group, i) => <path key={i} className="home-trend-current-line" d={curve(group)}/>)}
    {final && <circle className="home-trend-halo" cx={final.x} cy={final.y} r="7"/>}
    {points.map((point, i) => point && <circle key={i} className={`home-trend-sample${i === 0 && points.length > 1 ? ' is-previous' : ''}`} cx={point.x} cy={point.y} r={i === points.length - 1 ? 4 : 2.5}><title>{point.value.toFixed(digits)}{unit ?? (reference !== undefined ? '%' : ' goals / min')}</title></circle>)}
  </svg>;
}
function Change({ value, unit, digits }: { value: number | null; unit: string; digits: number }) {
  if (value === null) return null;
  const rounded = Number(value.toFixed(digits));
  return <span className="home-trend-change">{rounded === 0 ? 'Unchanged' : `${rounded > 0 ? '↑' : '↓'} ${Math.abs(rounded).toFixed(digits)} ${unit}`}<small>vs previous five</small></span>;
}
export function HomeTrends({ now, playerId, title = "Your recent trends" }: { now: number; playerId?: string; title?: string }) {
  const { games, rivalries, players } = useStore(), profile = useProfile();
  const player = allPlayers(rivalries, players).find(p => matchesProfile(p, playerId ?? profile));
  const kit = usePlayerAppearance(player?.name ?? '');
  const trends = useMemo(() => personalTrends(games, rivalries, player?.id ?? null, now), [games, rivalries, player?.id, now]);
  if (!player) return null;
  const { current, previous, comparable } = trends;
  const changes = TREND_RUNGS.map(rung => ({ rung, change: current.goals && previous.goals ? current.rungs[rung] / current.goals * 100 - previous.rungs[rung] / previous.goals * 100 : 0 }));
  const mixComparison = comparable && current.goals > 0 && previous.goals > 0;
  return <section className="home-trends" aria-label={title} style={{ '--trend-color': kit.color } as CSSProperties}>
    <div className="home-trends-heading"><div><h2>{title}</h2><span>{current.count ? `Last ${current.count} solo ${current.count === 1 ? 'game' : 'games'}` : 'Solo games'}</span></div>
      <Link to={`/players/${encodeURIComponent(player.id)}/games`} aria-label={playerId ? `View ${player.name} game history` : "View your game history"}><ArrowUpRight size={18}/></Link>
    </div>
    {current.count ? <div className="home-trends-body">
      <div className="home-trend-row">
        <div className="home-trend-copy"><span>Scoring pace</span><strong>{current.pace === null ? '—' : current.pace.toFixed(2)}<small>goals / min</small></strong><Change value={trends.paceDelta} unit="goals / min" digits={2}/>{current.timedCount < current.count && <small>{current.timedCount} timed games</small>}</div>
        <div className="home-trend-chart"><TrendComparison values={trends.rolling.map(point => point.pace)} previous={trends.paceDelta === null ? null : previous.pace} current={current.pace} digits={2} label="Goals per minute"/>{trends.rolling.length > 1 && <small>5-game average</small>}</div>
      </div>
      <div className="home-trend-row">
        <div className="home-trend-copy"><span>Goal share</span><strong>{current.share === null ? '—' : `${Math.round(current.share)}%`}</strong>{trends.shareDelta !== null && <span className="home-trend-change">Previously {Math.round(previous.share!)}%<small>in the previous five</small></span>}<small>{playerId ? "Share of the score" : "Your share of the score"}</small></div>
        <div className="home-trend-chart"><TrendComparison values={trends.rolling.map(point => point.share)} previous={trends.shareDelta === null ? null : previous.share} current={current.share} reference={50} digits={0} label="Goal share percent"/><small>Dotted line · 50%</small></div>
      </div>
      <div className="home-trend-mix">
        <div className="home-trend-mix-heading"><span>Rung mix</span><small>Last {current.count} solo {current.count === 1 ? 'game' : 'games'}</small></div>
        <RungStrip current={current}/>
        <div className="home-rung-legend">{TREND_RUNGS.map((rung, i) => {
          const change = changes[i].change;
          const direction = Math.abs(change) <= 3 + 1e-9 ? '=' : change > 0 ? '↑' : '↓';
          const roundedChange = Math.round(change);
          const signedChange = `${roundedChange > 0 ? '+' : roundedChange < 0 ? '−' : ''}${Math.abs(roundedChange)}`;
          const deltaTone = change > 1e-9 ? 'up' : change < -1e-9 ? 'down' : 'flat';
          const description = `${TREND_RUNG_NAMES[rung]} share ${direction === '=' ? 'roughly unchanged (within 3 percentage points)' : direction === '↑' ? 'up' : 'down'} versus previous five games`;
          return <div key={rung}><span><i data-rung={i}/>{TREND_RUNG_NAMES[rung]}</span><strong>{current.goals ? `${Math.round(current.rungs[rung] / current.goals * 100)}%` : '—'}{mixComparison && <span className="home-rung-direction" role="img" aria-label={description} title={description}>{direction}</span>}</strong>{mixComparison && <small className={`home-rung-delta is-${deltaTone}`} title="Percentage-point change versus previous 5 solo games" aria-label={`${TREND_RUNG_NAMES[rung]}: ${signedChange} percentage points versus previous 5 solo games`}>{signedChange}%</small>}</div>;
        })}</div>
        {mixComparison && <small className="home-rung-comparison-note">Change vs previous 5 solo games</small>}
      </div>
    </div> : <p className="home-trends-empty">Your trends will appear after your first solo game.</p>}
    {!comparable && current.count > 0 && <small className="home-trends-baseline">Comparisons begin after 10 solo games.</small>}
  </section>;
}
