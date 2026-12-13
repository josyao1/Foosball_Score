import { useView } from '../components/views/Views';
import { DivisionMatrix } from '../components/views/DivisionMatrix';
import type { Player } from '../lib/types';
import { useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { PlayerJersey } from '../components/PlayerJersey';
import { CountUp } from '../components/CountUp';
import { Dialog } from '../components/Dialog';
import { DivisionPhotos } from '../components/division-photos/DivisionPhotos';
import { useStore } from '../lib/store';
import { useProfile } from '../lib/profile';
import { matchesProfile } from '../lib/participants';
import { playerAppearance } from '../lib/playerAppearance';
import { DIVISION_PROMOTION_TARGET, divisionRecords } from '../lib/divisionRecords';
import { playerDivision, visibleInDivisions } from '../lib/divisions';
import { gameDate, gameTime } from '../lib/time';
import './divisions.css';

export function Divisions({ standalone = false }: { standalone?: boolean }) {
  const {games,rivalries,players}=useStore();
  const profile=useProfile();
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [opponent,setOpponent]=useState<Player>();
  const {view,tabs}=useView({standings:'Standings',matrix:'Matrix'});
  const records=useMemo(()=>{
    const result=divisionRecords(games,rivalries,players);
    return {...result,d2:result.d2.filter(row=>visibleInDivisions(row.player))};
  },[games,rivalries,players]);
  const {totals}=records,decided=totals.d1+totals.d2;
  const ahead=totals.d1>totals.d2?'d1':'d2';
  const share=decided?Math.round(totals[ahead]/decided*100):0;
  const selected=[...records.d1,...records.d2].find(row=>row.player.id===selectedId);
  const matches=selected?.matches.filter(m=>!opponent||opponent.id===m.opponent.id)??[];
  const upsets=<section className="division-upset-watch" aria-labelledby="upset-watch-title">
      <header>
        <h2 id="upset-watch-title">Closest to a first upset</h2>
        <p>Each D2 player’s closest loss against a D1 opponent they’ve yet to beat.</p>
      </header>
      {records.upsetWatch.length ? <ol>{records.upsetWatch.map(entry=><li key={entry.game.id}>
        <Link to={`/game/${entry.game.id}`}>
          <PlayerJersey name={entry.challenger.name} appearance={playerAppearance(entry.challenger)} decorative/>
          <div className="upset-watch-matchup"><strong>{entry.challenger.name}<span> vs {entry.opponent.name}</span></strong><small>Lost by {entry.margin} {entry.margin===1?'goal':'goals'}</small></div>
          <strong className="upset-watch-score">{entry.challengerScore}–{entry.opponentScore}</strong><ArrowUpRight size={16} aria-hidden="true"/>
        </Link>
      </li>)}</ol> : <p className="division-note">No first-upset chances to show yet.</p>}
    </section>;
  return <section className="divisions-page">
    <header className="divisions-heading">{standalone ? <h1>Divisions</h1> : <h2>Divisions</h2>}{tabs('Division views')}</header>
    <section className="division-matchup" aria-label="Division head-to-head">
      <div className="division-scoreline">
        <div><span>Division 1</span><strong><CountUp value={totals.d1}/></strong><small>wins</small></div>
        <span className="division-score-divider" aria-hidden="true">–</span>
        <div><span>Division 2</span><strong><CountUp value={totals.d2}/></strong><small>wins</small></div>
      </div>
      {decided>0 && <div className="division-balance" aria-hidden="true"><span style={{width:`${totals.d1/decided*100}%`}}/></div>}
      <p className="division-verdict">{!decided?'The first cross-division win is still to come.':totals.d1===totals.d2?'The divisions are level.':`Division ${ahead==='d1'?1:2} has won ${share}% of decided games.`}</p>
      <p className="division-sample">All-time 1v1 · <span>{totals.games} cross-division {totals.games===1?'game':'games'}</span>{totals.draws>0?` · ${totals.draws} ${totals.draws===1?'draw':'draws'}`:''}</p>
    </section>
    {view==='matrix'?<DivisionMatrix records={records} upsets={upsets} open={(id,other)=>{setSelectedId(id);setOpponent(other);}}/>:<>
    <div className="division-rosters">
      {(['d1','d2'] as const).map((division,index)=><section className={`division-roster division-roster-${division}`} key={division} aria-label={`Division ${index+1} roster`}>
        <header>
          <div><h2>Division {index+1}</h2><span>{records[division].length} players · vs Division {index===0?2:1}</span></div>
          <DivisionPhotos division={division}/>
        </header>
        <ul>{records[division].map(({player,wins,losses,draws,ownWins,ownLosses,promotionProgress})=>{
          const played=wins+losses+draws,rate=wins+losses?Math.round(wins/(wins+losses)*100):null;
          const kit=playerAppearance(player),mine=matchesProfile(player,profile);
          return <li key={player.id} className={mine?'is-mine':undefined} style={{'--division-player-color':kit.color} as CSSProperties}>
            <button type="button" className="division-player-button" aria-label={`View ${player.name}’s cross-division matches`} aria-haspopup="dialog" onClick={()=>{setSelectedId(player.id);setOpponent(undefined);}}>
            <PlayerJersey name={player.name} appearance={kit} decorative/>
            <span className="division-player"><strong>{player.name}{mine && <small>You</small>}</strong>
              <span>{played?`${played} ${played===1?'game':'games'}`:player.name.trim().toLowerCase()==='andrew'?'(hes not allowed to)':'Yet to play'}{draws?` · ${draws} ${draws===1?'draw':'draws'}`:''}</span>
              <span className="division-own-rate" title={`${ownWins} wins and ${ownLosses} losses against their own division`}>{ownWins+ownLosses?<><CountUp value={Math.round(ownWins/(ownWins+ownLosses)*100)}/>%</>:'—'} against own division</span>
              {division==='d2' && <span className="division-promotion-progress" title="Unique Division 1 opponents beaten. Andrew counts as 3.">{promotionProgress}/{DIVISION_PROMOTION_TARGET} beaten</span>}
              {rate!==null && <span className="division-player-bar" aria-hidden="true"><span style={{width:`${rate}%`}}/></span>}
            </span>
            <span className="division-player-record"><strong>{played?<><CountUp value={wins}/>W–<CountUp value={losses}/>L</>:'—'}</strong></span>
            </button>
          </li>;
        })}</ul>
        {!records[division].length && <p className="division-roster-empty">No players in this division yet.</p>}
      </section>)}
    </div>
    <p className="division-promotion-note">Beat 4 unique Division 1 players for promotion. Andrew counts as 3.</p>{upsets}</>}
    {selected && <Dialog title={`${selected.player.name} · Cross-division matches`} className="division-matches-dialog" closeOnBackdrop onClose={()=>{setSelectedId(null);setOpponent(undefined);}}>
      <p className="division-matches-summary">{opponent?<>vs {opponent.name} · {matches.length} {matches.length===1?'game':'games'}</>:<>vs Division {playerDivision(selected.player)==='d1'?2:1} · {selected.wins}W–{selected.losses}L{selected.draws?` · ${selected.draws} ${selected.draws===1?'draw':'draws'}`:''}</>}</p>
      {matches.length ? <ol className="division-matches-list">{matches.map(match=><li key={match.game.id}>
        <Link to={`/game/${match.game.id}`} onClick={()=>setSelectedId(null)}>
          <PlayerJersey name={match.opponent.name} appearance={playerAppearance(match.opponent)} decorative/>
          <span className="division-match-opponent"><strong>vs {match.opponent.name}</strong><small>{gameDate(match.game.started_at)} · {gameTime(match.game.started_at)}</small></span>
          <span className="division-match-result"><strong>{match.playerScore}–{match.opponentScore}</strong><small>{match.result}</small></span>
          <ArrowUpRight size={16} aria-hidden="true"/>
        </Link>
      </li>)}</ol> : <p className="division-note">No cross-division games yet.</p>}
    </Dialog>}
  </section>;
}
