import { useSeasonSwitch } from '../components/SeasonSwitch';
import { SEASON_ONE_START } from '../lib/seasons';
import { useView } from '../components/views/Views';
import { DivisionMatrix } from '../components/views/DivisionMatrix';
import type { Player } from '../lib/types';
import { lazy, Suspense, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { PlayerJersey } from '../components/PlayerJersey';
import { CountUp } from '../components/CountUp';
import { Dialog } from '../components/Dialog';
import { DemotionRule, PromotionBanner } from '../components/DivisionPromotion';
import { DivisionPhotos } from '../components/division-photos/DivisionPhotos';
import { useStore } from '../lib/store';
import { useProfile } from '../lib/profile';
import { matchesProfile } from '../lib/participants';
import { playerAppearance } from '../lib/playerAppearance';
import { andrewPromotionCredits, demotionRisk, divisionStandings, isAndrew, promotionCreditValue, type DivisionRecord } from '../lib/divisionRecords';
import { playerDivision, promotionTarget } from '../lib/divisions';
import { gameDate, gameTime } from '../lib/time';
import './divisions.css';

const DivisionBoard=lazy(()=>import('./Forum').then(m=>({default:m.DivisionBoard})));

function CreditRail({earned,target,id}:{earned:number;target:number;id?:string}) {
  return <span className="division-promotion-progress" id={id}>
    <span className="credit-rail" aria-hidden="true">{Array.from({length:target},(_,index)=>
      <i key={index} className={index<earned?'earned':undefined}/>)}</span>
    <span>{earned}/{target} credits</span>
  </span>;
}

function PromotionCredits({record,d1,asOf}:{record:DivisionRecord;d1:DivisionRecord[];asOf:number}) {
  const opponents=new Map(d1.map(({player})=>[player.id,player]));
  const earned=new Set<string>();
  for(const {result,opponent} of record.matches) {
    if(result!=='Win')continue;
    earned.add(opponent.id);
    opponents.set(opponent.id,opponent);
  }
  return <section className="promotion-breakdown" aria-label="Promotion credits">
    <header><strong>Promotion</strong><CreditRail earned={record.promotionProgress} target={promotionTarget(asOf)}/></header>
    <ul>{[...opponents.values()].map(player=>{
      const won=earned.has(player.id);
      const value=promotionCreditValue(player,asOf);
      return <li key={player.id} className={won?'earned':undefined}>
        <PlayerJersey name={player.name} appearance={playerAppearance(player)} decorative/>
        <strong>{player.name}</strong>
        <small>{won?'✓ Earned':'Available'} · {value}</small>
      </li>;
    })}</ul>
  </section>;
}

export function Divisions({ standalone = false }: { standalone?: boolean }) {
  const {games,rivalries,players}=useStore();
  const profile=useProfile();
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [opponent,setOpponent]=useState<Player>();
  const {view,tabs}=useView({standings:'Standings',matrix:'Matrix',discussion:'Rework ideas'});
  const {today,launched,archived,seasonSwitch}=useSeasonSwitch();
  const asOf=useMemo(()=>archived ? SEASON_ONE_START-1 : Date.now(),
    [games,rivalries,players,today,archived]);
  const records=useMemo(()=>divisionStandings(games,rivalries,players,asOf),[games,rivalries,players,asOf]);
  const {totals}=records,decided=totals.d1+totals.d2;
  const ahead=totals.d1>totals.d2?'d1':'d2';
  const share=decided?Math.round(totals[ahead]/decided*100):0;
  const selected=[...records.d1,...records.d2].find(row=>row.player.id===selectedId);
  const matches=selected?.matches.filter(m=>!opponent||opponent.id===m.opponent.id)??[];
  const upsets=<section className="division-upset-watch" aria-labelledby="upset-watch-title">
      <h2 id="upset-watch-title">Closest to a first upset</h2>
      {records.upsetWatch.length ? <ol>{records.upsetWatch.map(entry=><li key={entry.game.id}>
        <Link to={`/game/${entry.game.id}`}>
          <PlayerJersey name={entry.challenger.name} appearance={playerAppearance(entry.challenger)} decorative/>
          <div className="upset-watch-matchup"><strong>{entry.challenger.name}<span> vs {entry.opponent.name}</span></strong><small>Lost by {entry.margin} {entry.margin===1?'goal':'goals'}</small></div>
          <strong className="upset-watch-score">{entry.challengerScore}–{entry.opponentScore}</strong><ArrowUpRight size={16} aria-hidden="true"/>
        </Link>
      </li>)}</ol> : <p className="division-note">No first-upset chances to show yet.</p>}
    </section>;
  const heading=<header className="divisions-heading"><div className="divisions-title">{standalone ? <h1>Divisions</h1> : <h2>Divisions</h2>}{view!=='discussion'&&seasonSwitch}</div>{tabs('Division views')}</header>;
  if(view==='discussion') return <section className="divisions-page">{heading}
    <Suspense fallback={<p role="status">Loading discussions…</p>}><DivisionBoard/></Suspense>
  </section>;
  return <section className="divisions-page">
    {heading}
    {!launched && <PromotionBanner panel now={asOf}/>}
    <section className="division-matchup" aria-label="Division head-to-head">
      <div className="division-scoreline">
        <div><span>Division 1</span><strong><CountUp value={totals.d1}/></strong><small>wins</small></div>
        <span className="division-score-divider" aria-hidden="true">–</span>
        <div><span>Division 2</span><strong><CountUp value={totals.d2}/></strong><small>wins</small></div>
      </div>
      {decided>0 && <div className="division-balance" aria-hidden="true"><span style={{width:`${totals.d1/decided*100}%`}}/></div>}
      <p className="division-verdict">{!decided?'The first cross-division win is still to come.':totals.d1===totals.d2?'The divisions are level.':`Division ${ahead==='d1'?1:2} has won ${share}% of decided games.`}</p>
    </section>
    {view==='matrix'?<DivisionMatrix records={records} upsets={upsets} open={(id,other)=>{setSelectedId(id);setOpponent(other);}}/>:<>
    <div className="division-rosters">
      {(['d1','d2'] as const).map((division,index)=><section className={`division-roster division-roster-${division}`} key={division} aria-label={`Division ${index+1} roster`}>
        <header>
          <div><h2>Division {index+1}</h2><span>{records[division].length} players · vs Division {index===0?2:1}</span></div>
          <DivisionPhotos division={division}/>
        </header>
        <ul>{records[division].map(record=>{
          const {player,wins,losses,draws,ownWins,ownLosses,promotionProgress}=record;
          const played=wins+losses+draws,rate=wins+losses?Math.round(wins/(wins+losses)*100):null;
          const kit=playerAppearance(player),mine=matchesProfile(player,profile);
          const career=division==='d2'&&launched&&!archived ? records.careerD1Wins.get(player.id)??0 : null;
          const currentD1=division==='d1'&&launched&&!archived;
          const ownLabel=currentD1&&!isAndrew(player)?'vs D1 excluding Andrew':'against own division';
          const risk=currentD1?demotionRisk(record):null;
          const description=risk?'risk-'+player.id:career!==null?'career-d1-'+player.id:undefined;
          return <li key={player.id} className={mine?'is-mine':undefined} style={{'--division-player-color':kit.color} as CSSProperties}>
            <button type="button" className="division-player-button" aria-label={`View ${player.name}’s cross-division matches`} aria-describedby={[description,division==='d2'?'credits-'+player.id:null].filter(Boolean).join(' ')||undefined} aria-haspopup="dialog" onClick={()=>{setSelectedId(player.id);setOpponent(undefined);}}>
            <PlayerJersey name={player.name} appearance={kit} decorative/>
            <span className="division-player"><strong>{player.name}{mine && <small>You</small>}
              {risk&&<small className="division-risk" id={description}>Demotion risk · vs {risk}</small>}
            </strong>
              <span>{played?`${played} ${played===1?'game':'games'}`:(!launched||archived)&&isAndrew(player)?'(hes not allowed to)':'Yet to play'}{draws?` · ${draws} ${draws===1?'draw':'draws'}`:''}</span>
              <span className="division-own-rate" title={`${ownWins} wins and ${ownLosses} losses ${ownLabel}`}>{ownWins+ownLosses?<><CountUp value={Math.round(ownWins/(ownWins+ownLosses)*100)}/>%</>:'—'} {ownLabel}</span>
              {division==='d2' && <CreditRail id={'credits-'+player.id} earned={promotionProgress} target={promotionTarget(asOf)}/>}
              {division==='d1' && rate!==null && <span className="division-player-bar" aria-hidden="true"><span style={{width:`${rate}%`}}/></span>}
            </span>
            <span className="division-player-record"><strong>{played?<><CountUp value={wins}/>W–<CountUp value={losses}/>L</>:'—'}</strong>
              {career!==null&&<span id={'career-d1-'+player.id}>{career} career {career===1?'win':'wins'} vs D1</span>}
            </span>
            </button>
          </li>;
        })}</ul>
        {!records[division].length && <p className="division-roster-empty">No players in this division yet.</p>}
        {division==='d2'&&<p className="division-demotion">Each D1 opponent counts once toward promotion. Andrew is worth {andrewPromotionCredits(asOf)} credits.</p>}
        {division==='d1'&&!archived&&<p className="division-demotion">{!launched&&'Season 1 · '}<DemotionRule/></p>}
      </section>)}
    </div>
    {upsets}</>}
    {selected && <Dialog title={`${selected.player.name} · Cross-division matches`} className="division-matches-dialog" closeOnBackdrop onClose={()=>{setSelectedId(null);setOpponent(undefined);}}>
      <p className="division-matches-summary">{opponent?<>vs {opponent.name} · {matches.length} {matches.length===1?'game':'games'}</>:<>vs Division {playerDivision(selected.player,asOf)==='d1'?2:1} · {selected.wins}W–{selected.losses}L{selected.draws?` · ${selected.draws} ${selected.draws===1?'draw':'draws'}`:''}</>}</p>
      {!opponent && playerDivision(selected.player,asOf)==='d2' && <PromotionCredits record={selected} d1={records.d1} asOf={asOf}/>}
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
