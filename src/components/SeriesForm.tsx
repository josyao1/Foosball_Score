import { winner } from '../lib/stats';
import { gameDate } from '../lib/time';
import type { Game } from '../lib/types';
import type { displayTeams } from '../lib/participants';

type Teams = ReturnType<typeof displayTeams>;

export function SeriesForm({games,teams}:{games:Game[];teams:Teams}) {
  const completed=games.filter(g=>g.ended_at).sort((a,b)=>Date.parse(a.ended_at!)-Date.parse(b.ended_at!) || a.id.localeCompare(b.id));
  if (!completed.length) return null;

  let lead=0;
  const margins=completed.map(game=>{
    const side=winner(game);
    if(side) lead+=side===teams[0].side?1:-1;
    return lead;
  });
  const peaks=[Math.max(0,...margins),Math.max(0,...margins.map(m=>-m))];
  const step=300/margins.length;
  const scale=27/Math.max(1,...peaks);
  return <figure className="series-form series-race">
    <figcaption>Series lead after each game</figcaption>
    <svg role="img" aria-label={teams.map((t,i)=>t.name+' largest lead '+peaks[i]).join(', ')} viewBox="0 0 300 60" preserveAspectRatio="none">
      <path d="M0 30H300" stroke="var(--line)" strokeWidth="1"/>
      {margins.map((margin,i)=><rect key={completed[i].id} x={(i+.5)*step-Math.min(6,.4*step)}
        width={Math.min(12,.8*step)} y={margin?30-Math.max(0,margin)*scale:29}
        height={margin?Math.abs(margin)*scale:2} rx=".7" fill={margin>0?'#28695e':margin<0?'#ac542d':'var(--line)'}>
        <title>{gameDate(completed[i].ended_at!)} · {margin?teams[margin>0?0:1].name+' by '+Math.abs(margin):'Level'}</title>
      </rect>)}
    </svg>
    <div>{teams.map((t,i)=><span key={t.side}>{i?'↓':'↑'} {t.name} · {peaks[i]?'up to +'+peaks[i]:'never led'}</span>)}</div>
  </figure>;
}
