import { BackLink, usePageState } from '../components/PageHistory';
import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { PlayerJersey } from '../components/PlayerJersey';
import { PassportGameList } from '../components/PassportGameList';
import { playerGameHistory } from '../lib/playerGameHistory';
import { playerPassports } from '../lib/players';
import { useStore } from '../lib/store';
import './player-game-history.css';

type Filter = 'all'|'solo'|'team';
const BATCH=20;

export function PlayerGameHistory() {
  const {playerId} = useParams();
  const {games,rivalries,players} = useStore();
  const player = useMemo(()=>playerPassports(games,rivalries,players).find(p=>p.key===playerId),[games,rivalries,players,playerId]);
  const entries = useMemo(()=>playerGameHistory(games,rivalries,playerId??''),[games,rivalries,playerId]);
  const [filter,setFilter]=usePageState<Filter>('game-filter','all');
  const [limit,setLimit]=usePageState('game-limit',BATCH);
  if(!player)return <div className="empty-state"><h1>Player not found</h1><Link className="button secondary" to="/players">Back to players</Link></div>;
  const teamCount=entries.filter(entry=>entry.team).length;
  const soloCount=entries.length-teamCount;
  const filtered=entries.filter(entry=>filter==='all'||(filter==='team'?entry.team:!entry.team));
  const visible=filtered.slice(0,limit);
  const buttons:[Filter,string,number][]=[['all','All games',entries.length],['solo','Solo',soloCount],['team','Team',teamCount]];
  return <div className="player-history-page">
    <BackLink className="rivalry-directory-back" to="/players">Players</BackLink>
    <header className="player-history-hero">
      <div className="player-history-jersey"><PlayerJersey name={player.name}/></div>
      <div className="player-history-title"><span>Player archive</span><h1>{player.name}</h1><p>Every finished game. Every result.</p></div>
      <dl className="player-history-record">
        <div><dt>Games</dt><dd>{player.played}</dd></div>
        <div><dt>Record</dt><dd>{player.wins}<small>W</small> {player.losses}<small>L</small>{player.draws>0&&<> {player.draws}<small>D</small></>}</dd></div>
        <div><dt>Win rate</dt><dd>{player.played?Math.round(player.wins/player.played*100)+'%':'—'}</dd></div>
      </dl>
    </header>
    <section className="player-history-log" aria-label={player.name+' game history'}>
      <div className="player-history-toolbar">
        <div><h2>Game history</h2><p>{filtered.length} {filtered.length===1?'game':'games'} · Most recent first</p></div>
        <div className="player-history-filters" role="group" aria-label="Filter game type">
          {buttons.map(([value,label,count])=><button key={value} type="button" aria-pressed={filter===value} onClick={()=>{if(filter!==value){setFilter(value);setLimit(BATCH);}}}>{label}<small>{count}</small></button>)}
        </div>
      </div>
      {visible.length ? <><PassportGameList entries={visible} showType label={player.name+' games'}/>
        {filtered.length>visible.length&&<button type="button" className="player-history-load" onClick={()=>setLimit(n=>n+BATCH)}>Show more games <ChevronDown size={16}/></button>}
      </> : <p className="player-history-empty">{entries.length?'No '+filter+' games in this player’s history.':'No finished games for this player yet.'}</p>}
    </section>
  </div>;
}
