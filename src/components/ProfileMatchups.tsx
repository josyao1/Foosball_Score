import { useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import type { PlayerChemistry } from '../lib/chemistry';
import type { PlayerGameEntry } from '../lib/playerGameHistory';
import type { Player, Rivalry } from '../lib/types';
import { matchupDetail, matchupWinRate, type MatchupMode } from '../lib/profileMatchups';
import { playerAppearance } from '../lib/playerAppearance';
import { gameDate } from '../lib/time';
import { PlayerJersey } from './PlayerJersey';

const modes: {key:MatchupMode;label:string}[]=[{key:'with',label:'Partners'},{key:'singles',label:'1v1 opponents'},{key:'teams',label:'Team opponents'}];
const PAGE=4;
export function ProfileMatchups({player,data,entries,rivalries}:{player:Player;data?:PlayerChemistry;entries:PlayerGameEntry[];rivalries:Rivalry[]}) {
  const [mode,setMode]=useState<MatchupMode>(data?.with.length?'with':data?.singles.length?'singles':'with');
  const [selection,setSelection]=useState('');
  const pairs=data?.[mode]??[];
  const pair=pairs.find(p=>p.person.id===selection)??pairs[0];
  const page=pair?Math.floor(pairs.indexOf(pair)/PAGE):0;
  const detail=useMemo(()=>pair?matchupDetail(entries,rivalries,player.id,pair.person.id,mode):null,[entries,rivalries,player.id,pair,mode]);
  const rate=pair?matchupWinRate(pair):null;
  return <section className="profile-panel profile-partnerships profile-matchup-browser" aria-label="Partners and opponents">
    <header><h2>Partners & opponents</h2><span>All time</span></header>
    <div className="profile-matchup-modes" role="group" aria-label="Matchup type">{modes.map(item=><button key={item.key} type="button" aria-pressed={item.key===mode} onClick={()=>{setMode(item.key);setSelection('');}}>{item.label}</button>)}</div>
    {pair && detail ? <div className="profile-matchup-layout">
      <div className="profile-matchup-picker">
        <p>{pairs.length} {mode==='with'?'partners':'opponents'} <span>Most played first</span></p>
        <div className="profile-matchup-people" role="group" aria-label="Choose a matchup">{pairs.slice(page*PAGE,page*PAGE+PAGE).map(p=><button type="button" key={p.person.id} aria-pressed={pair.person.id===p.person.id} onClick={()=>setSelection(p.person.id)}>
          <PlayerJersey name={p.person.name} appearance={playerAppearance(p.person)} decorative/><span><strong>{p.person.name}</strong><small>{p.played} {p.played===1?'game':'games'}</small></span><ArrowUpRight size={13} aria-hidden="true"/>
        </button>)}</div>
        {pairs.length>PAGE && <nav className="profile-matchup-paging" aria-label="Matchup people pages"><button type="button" aria-label="Previous matchup people" disabled={page===0} onClick={()=>setSelection(pairs[(page-1)*PAGE].person.id)}><ChevronLeft size={17}/></button><span>{page*PAGE+1}–{Math.min((page+1)*PAGE,pairs.length)} of {pairs.length}</span><button type="button" aria-label="Next matchup people" disabled={(page+1)*PAGE>=pairs.length} onClick={()=>setSelection(pairs[(page+1)*PAGE].person.id)}><ChevronRight size={17}/></button></nav>}
      </div>
      <div className="profile-matchup-detail" style={{'--matchup-other':playerAppearance(pair.person).color} as CSSProperties}>
        <div className="profile-matchup-scoreboard">
          <div className="profile-matchup-duo"><span><PlayerJersey name={player.name} appearance={playerAppearance(player)} decorative/><b>{player.name}</b></span><i aria-hidden="true">{mode==='with'?'+':'vs'}</i><span><PlayerJersey name={pair.person.name} appearance={playerAppearance(pair.person)} decorative/><b>{pair.person.name}</b></span></div>
          <div className="profile-matchup-record"><span>{mode==='with'?'Together':mode==='singles'?'Head to head':'On opposing teams'}</span><strong>{pair.wins}<small>W</small><i>–</i>{pair.losses}<small>L</small></strong><span>{rate===null?'No decided games':`${rate}% wins`}{pair.draws?` · ${pair.draws} drawn`:''}</span></div>
        </div>
        <dl className="profile-matchup-facts">
          <div><dt>Goal difference</dt><dd data-tone={detail.difference>0?'up':detail.difference<0?'down':'flat'}>{detail.difference>0?'+':''}{detail.difference}</dd><small>{detail.goalsFor} for · {detail.goalsAgainst} against</small></div>
          <div><dt>Average score</dt><dd>{detail.averageFor?.toFixed(1)}<span>–</span>{detail.averageAgainst?.toFixed(1)}</dd><small>{mode==='singles'?`${player.name} first`:'Team scores · your side first'}</small></div>
          <div><dt>Close games</dt><dd>{detail.closeWins+detail.closeLosses?`${detail.closeWins}W–${detail.closeLosses}L`:'—'}</dd><small>Decided by 1–2 goals</small></div>
        </dl>
        <div className="profile-matchup-form"><header><h3>Last {Math.min(detail.matches.length,5)} {detail.matches.length===1?'game':'games'}</h3><span>Latest first</span></header><ol>{detail.matches.slice(0,5).map(entry=><li key={entry.game.id}><Link to={`/game/${entry.game.id}`} data-result={entry.result} aria-label={`${gameDate(entry.game.ended_at!)}: ${entry.result==='W'?'Won':entry.result==='L'?'Lost':'Drew'} ${entry.own}–${entry.against} vs ${entry.opponent}. View game`} title={`${gameDate(entry.game.ended_at!)} · vs ${entry.opponent}`}><b>{entry.result}</b><strong>{entry.own}–{entry.against}</strong><ArrowUpRight size={11} aria-hidden="true"/></Link></li>)}</ol></div>
        {mode==='with' && <p className="profile-matchup-attribution"><strong>Recorded scorers</strong><span>{player.name} <b>{pair.ownGoals}</b></span><span>{pair.person.name} <b>{pair.partnerGoals}</b></span>{pair.unattributed>0 && <span>{pair.unattributed} goals unassigned</span>}</p>}
        {mode==='teams' && <p className="profile-caption">Includes 2v2 and 1v2 games against {pair.person.name}.</p>}
      </div>
    </div> : <p className="profile-caption">{mode==='with'?'Play with a teammate to start building a partnership.':mode==='singles'?'Your 1v1 matchups will appear after a finished game.':'Team opponents will appear after a finished team game.'}</p>}
  </section>;
}

export function DivisionWinRing({wins,losses}:{wins:number;losses:number}) {
  const rate=matchupWinRate({wins,losses});
  return <div className="profile-division-ring" role="img" aria-label={rate===null?'No decided games':`${rate}% wins`}><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42"/><circle cx="50" cy="50" r="42" pathLength="100" strokeDasharray={`${rate??0} ${100-(rate??0)}`} transform="rotate(-90 50 50)"/></svg><strong>{rate===null?'—':`${rate}%`}<small>wins</small></strong></div>;
}
