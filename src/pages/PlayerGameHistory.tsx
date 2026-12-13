import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronDown, Trophy } from 'lucide-react';
import { BackLink, usePageState } from '../components/PageHistory';
import { HistoryWeek, historyDate } from '../components/HistoryWeek';
import { PlayerJersey } from '../components/PlayerJersey';
import { playerGameHistory } from '../lib/playerGameHistory';
import { playerAppearance } from '../lib/playerAppearance';
import { useStore } from '../lib/store';
import { useElo } from '../lib/useElo';
import { eloDelta } from '../lib/elo';
import { clock, duration } from '../lib/stats';
import { gameTime } from '../lib/time';
import { mondayOf, pacificDay } from '../lib/weeklyFeature';
import { allPlayers } from '../lib/participants';
import './player-game-history.css';

const filters = ['All games','1v1','Teams','Tournament'] as const;
const BATCH=20;

export function PlayerGameHistory() {
  const {playerId} = useParams();
  const {games,rivalries,players} = useStore();
  const {impacts} = useElo();
  const player = allPlayers(rivalries,players).find(p=>p.id===playerId);
  const entries = useMemo(()=>{
    return playerGameHistory(games,rivalries,playerId??'').map(entry=>{
      const {game}=entry;
      const day=pacificDay(Date.parse(game.ended_at!));
      const delta=impacts.get(game.id)?.changes.find(change=>change.player.id===playerId)?.delta;
      return {...entry,day,week:mondayOf(day),delta};
    });
  },[games,rivalries,playerId,impacts]);
  const [filter,setFilter]=usePageState<typeof filters[number]>('game-filter','All games');
  const [week,setWeek]=usePageState('game-week','');
  const [limit,setLimit]=usePageState('game-limit',BATCH);
  if(!player)return <div className="empty-state"><h1>Player not found</h1><Link className="button secondary" to="/players">Back to players</Link></div>;
  const played=entries.length;
  const wins=entries.filter(e=>e.result==='W').length;
  const losses=entries.filter(e=>e.result==='L').length;
  const draws=played-wins-losses;
  const weeks=[...new Set(entries.map(e=>e.week))];
  const filtered=entries.filter(e=>(!week||week===e.week)&&(
    filter==='1v1'?!e.team:filter==='Teams'?e.team:filter==='Tournament'?e.game.tournament:true));
  const days=new Map<string,{rows:typeof entries;W:number;L:number;D:number}>();
  filtered.forEach((entry,i)=>{
    const group=days.get(entry.day)??{rows:[],W:0,L:0,D:0};
    group[entry.result]++;
    if(i<limit)group.rows.push(entry);
    days.set(entry.day,group);
  });
  return <div className="player-history-page">
    <BackLink className="rivalry-directory-back" to="/players">Players</BackLink>
    <header className="player-history-hero">
      <PlayerJersey name={player.name} appearance={playerAppearance(player)} showHeadshot/>
      <div><h1>{player.name}</h1><span>{played} career games</span></div>
      <div className="player-history-record"><strong>{wins}W–{losses}L{draws>0&&' · '+draws+'D'}</strong>
        <span>{played?Math.round(wins/played*100)+'% win rate':'No results'}</span></div>
    </header>
    <section className="player-history-log" aria-label={player.name+' game history'}>
      <header><h2>Game history <small>{filtered.length}</small></h2>
        <HistoryWeek week={week} weeks={weeks} onChange={value=>{setWeek(value);setLimit(BATCH)}}/>
      </header>
      <div className="history-filters" role="group" aria-label="Filter game type">
        {filters.map(value=><button key={value} type="button" aria-pressed={filter===value} onClick={()=>{setFilter(value);setLimit(BATCH)}}>{value}</button>)}
      </div>
      {Array.from(days,([day,{rows,W,L,D}])=>rows.length>0&&<section className="history-day" key={day}>
        <header><h3>{historyDate(day)}</h3><span>{W}W–{L}L{D>0&&' · '+D+'D'}</span></header>
        {rows.map(({game,result,opponent,teammates,own,against,delta})=>
          <Link className="personal-game" key={game.id} to={'/game/'+game.id} data-result={result}>
            <span className="personal-result" aria-label={{W:'Win',L:'Loss',D:'Draw'}[result]}>{result}</span>
            <div className="personal-rival"><strong>vs {opponent}</strong>{teammates.length>0&&<small>with {teammates.join(' & ')}</small>}</div>
            <strong className="personal-score">{own}–{against}</strong>
            <small className="personal-time">{game.tournament&&<Trophy size={12} aria-label="Tournament"/>}{gameTime(game.ended_at!)} · {clock(duration(game))}</small>
            {delta!==undefined&&<small className="personal-elo" data-gain={delta>0} data-loss={delta<0}>Elo {eloDelta(delta)}</small>}
          </Link>)}
      </section>)}
      {!filtered.length&&<div className="empty-state"><p>{entries.length?'No games match these filters.':'No finished games yet.'}</p>
        {entries.length>0&&<button className="text-button" onClick={()=>{setFilter('All games');setWeek('');setLimit(BATCH)}}>Show all games</button>}</div>}
      {filtered.length>limit&&<button className="text-button player-history-load" onClick={()=>setLimit(n=>n+BATCH)}>Show more games <ChevronDown size={16}/></button>}
    </section>
  </div>;
}
