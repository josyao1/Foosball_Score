import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, Radio } from 'lucide-react';
import type { Entry } from '../RivalryCollection';
import { sidePlayers } from '../../lib/participants';
import { playerAppearance } from '../../lib/playerAppearance';
import { gameScore, winner } from '../../lib/stats';
import { gameDate } from '../../lib/time';
import { PlayerJersey } from '../PlayerJersey';
import { RivalryTime } from '../RivalryTime';
import './rivalry-views.css';

function sides(e:Entry) {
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
function Form({entry:e}:{entry:Entry}) {
  const games=e.history.filter(g=>g.ended_at).sort((a,b)=>Date.parse(a.ended_at!)-Date.parse(b.ended_at!) || a.id.localeCompare(b.id));
  return <span className="rv-form" title={e.teams[0].name+' · recent form'}>{games.slice(-5).map(game=>{
    const side=winner(game),result=side===null?'D':side===e.teams[0].side?'W':'L';
    return <i key={game.id} data-result={result} title={gameDate(game.started_at)}>{result}</i>;
  })}</span>;
}
function LastGame({entry:e,hero}:{entry:Entry;hero:boolean}) {
  const game=e.recent[0];
  if(!game)return <span className="rv-last">First meeting</span>;
  const final=gameScore(game);
  return <span className="rv-last">
    <span>Last <b>{final[e.teams[0].side]}–{final[e.teams[1].side]}</b></span>
    {hero?<time>{gameDate(game.started_at)}</time>:<RivalryTime ms={e.stats.playingMs}/>}
  </span>;
}
function Duel({entry:e,hero}:{entry:Entry;hero:boolean}) {
  const [a,b]=sides(e);
  const colors={'--home':a.color,'--away':a.color===b.color?'#ae672f':b.color} as CSSProperties;
  return <Link to={'/rivalry/'+e.rivalry.id} className={hero?'rv-ticket':'rv-row'} style={colors}>
    {hero&&<header><span>{a.players.length}v{b.players.length} · {e.stats.completed} {e.stats.completed===1?'meeting':'meetings'}</span>
      <RivalryTime ms={e.stats.playingMs}/><ArrowUpRight size={15}/></header>}
    <div className="rv-score"><Team team={a}/><strong><b>{a.wins}</b>–<b>{b.wins}</b></strong><Team team={b}/></div>
    {hero?<footer><LastGame entry={e} hero={hero}/><Form entry={e}/></footer>:<><LastGame entry={e} hero={hero}/><ChevronRight size={15}/></>}
  </Link>;
}
export function RivalryViews({entries}:{entries:Entry[]}) {
  const picks=entries.filter(e=>e.stats.completed>0).slice(0,9);
  if(!picks.length)picks.push(...entries.slice(0,9));
  return <section className="rv-views">
    <div className="rv-nav"><h2>Matchday</h2><Link to="/rivalries/all">All rivalries · {entries.length}<ChevronRight size={16}/></Link></div>
    {entries.filter(e=>e.live&&e.latest).map(e=><Link className="rv-live" key={e.rivalry.id} to={'/game/'+e.latest!.id+'/watch'}><Radio size={16}/> Live · {e.teams[0].name} vs {e.teams[1].name}<ChevronRight size={16}/></Link>)}
    <div className="rv-highlights" role="region" aria-label="Featured rivalries">{picks.slice(0,3).map(e=><Duel key={e.rivalry.id} entry={e} hero/>)}</div>
    <div className="rv-list">{picks.slice(3).map(e=><Duel key={e.rivalry.id} entry={e} hero={false}/>)}</div>
  </section>;
}
