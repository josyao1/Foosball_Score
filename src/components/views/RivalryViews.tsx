import { memo, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronRight } from 'lucide-react';
import type { Entry } from '../RivalryCollection';
import { sidePlayers } from '../../lib/participants';
import { playerAppearance } from '../../lib/playerAppearance';
import { gameScore, winner } from '../../lib/stats';
import { gameDate } from '../../lib/time';
import { PlayerJersey } from '../PlayerJersey';
import { RivalryTime } from '../RivalryTime';
import './rivalry-views.css';

type TicketEntry = Pick<Entry, 'rivalry' | 'teams' | 'stats'>;

function sides(e:TicketEntry) {
  return e.teams.map(t=>{
    const players=sidePlayers(e.rivalry,t.side);
    return {...t,players,wins:e.stats.wins[t.side],color:players.length?playerAppearance(players[0]).color:'var(--text)'};
  });
}
function Team({team}:{team:ReturnType<typeof sides>[number]}) {
  return <span className="rv-team">
    <span>{team.players.map(p=><PlayerJersey key={p.id} name={p.name} appearance={playerAppearance(p)} decorative/>)}</span>
    <b>{team.name.replace(' and ',' & ')}</b>
  </span>;
}
function Form({entry:e}:{entry:TicketEntry}) {
  return <span className="rv-form" title={e.teams[0].name+' · recent form'}>{e.stats.recent.map(game=>{
    const side=winner(game),result=side===null?'D':side===e.teams[0].side?'W':'L';
    const score=gameScore(game);
    const label=gameDate(game.started_at)+' · '+score[e.teams[0].side]+'–'+score[e.teams[1].side];
    return <i key={game.id} data-result={result} title={label}>{result}</i>;
  })}</span>;
}
function LastGame({entry:e}:{entry:TicketEntry}) {
  const game=e.stats.recent.at(-1);
  if(!game)return <span className="rv-last">First meeting</span>;
  const final=gameScore(game);
  return <span className="rv-last">
    <span>Last <b>{final[e.teams[0].side]}–{final[e.teams[1].side]}</b></span>
    <time>{gameDate(game.started_at)}</time>
  </span>;
}
export const RivalryTicket = memo(function RivalryTicket({entry:e,seasonQuery=''}:{entry:TicketEntry;seasonQuery?:string}) {
  const [a,b]=sides(e);
  const colors={'--home':a.color,'--away':a.color===b.color?'#ae672f':b.color} as CSSProperties;
  return <Link to={'/rivalry/'+e.rivalry.id+seasonQuery} className="rv-ticket" style={colors}>
    <header><span>{a.players.length}v{b.players.length} · {e.stats.completed} {e.stats.completed===1?'meeting':'meetings'}{e.stats.draws>0 && ' · '+e.stats.draws+' drawn'}</span>
      <RivalryTime ms={e.stats.playingMs}/><ArrowUpRight size={15}/></header>
    <div className="rv-score"><Team team={a}/><strong><b>{a.wins}</b>–<b>{b.wins}</b></strong><Team team={b}/></div>
    <footer><LastGame entry={e}/><Form entry={e}/></footer>
  </Link>;
});
export function RivalryViews({entries,seasonQuery=''}:{entries:Entry[];seasonQuery?:string}) {
  const picks=entries.filter(e=>e.stats.completed>0).slice(0,9);
  if(!picks.length)picks.push(...entries.slice(0,9));
  return <section className="rv-views">
    <div className="rv-nav"><h2>Matchday</h2><Link to={'/rivalries/all'+seasonQuery}>All rivalries · {entries.length}<ChevronRight size={16}/></Link></div>
    <div className="rv-highlights" role="region" aria-label="Featured rivalries">
      {picks.map(e=><RivalryTicket seasonQuery={seasonQuery} key={e.rivalry.id} entry={e}/>)}
    </div>
  </section>;
}
