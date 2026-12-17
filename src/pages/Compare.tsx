import { leagueDays } from '../lib/weeklyFeature';
import { SearchField } from '../components/SearchField';
import { usePageState } from '../components/PageHistory';
import { useMemo, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, ArrowUpRight, ChevronDown, Check, SlidersHorizontal, Timer } from 'lucide-react';
import { useStore } from '../lib/store';
import { allPlayers, matchesProfile, sidePlayers } from '../lib/participants';
import { useProfile } from '../lib/profile';
import { scheduleRank, opponentElo } from '../lib/schedule';
import { useElo, useSinglesSchedule } from '../lib/useElo';
import { eloNumber } from '../lib/elo';
import { playerAppearance } from '../lib/playerAppearance';
import { comparePlayers, type ComparisonStats, type ComparisonEntry } from '../lib/playerComparison';
import { clock, duration, score } from '../lib/stats';
import { dateFormatter, gameDate, shortTime } from '../lib/time';
import { otherSide, type Player } from '../lib/types';
import { PlayerJersey } from '../components/PlayerJersey';
import { Dialog } from '../components/Dialog';
import { CompareStakes } from '../components/CompareStakes';
import { CompareDivisions,CompareForm,CompareStyle,ComparePressure,CompareRecords } from '../components/CompareInsights';
import './compare.css';

const records=(s:ComparisonStats)=>`${s.wins}W–${s.losses}L${s.draws?` · ${s.draws}D`:''}`;
const pct=(n:number|null)=>n===null?'—':`${Math.round(n)}%`;
const decimal=(n:number|null,digits=1)=>n===null?'—':n.toFixed(digits);
const margin=(n:number|null)=>n===null?'—':Math.abs(n)<.05?'0.0':(n>0?'+':'')+decimal(n);
function Games({entries,label,opponent}:{entries:ComparisonEntry[];label:string;opponent:Player}){
 return <ul className="compare-matches" aria-label={label}>{entries.map(({game,rivalry,side,playerId})=>{
   const other=otherSide(side), s=score(game.goals);
   const team=sidePlayers(rivalry,side), rivals=sidePlayers(rivalry,other);
   const teammate=team.find(p=>p.id!==playerId), partner=rivals.find(p=>p.id!==opponent.id);
   const winner=s[side]===s[other]?null:s[side]>s[other]?team.find(p=>p.id===playerId):opponent;
   return <li key={game.id}><Link to={`/game/${game.id}`}>
     <span>
       <time dateTime={game.ended_at!}>{gameDate(game.ended_at!)} · {shortTime(game.ended_at!)}</time>
       {teammate&&partner&&<small>Teammates · {teammate.name} vs {partner.name}</small>}
     </span>
     <span className="compare-duration"><Timer size={13} aria-label="Duration"/>{clock(duration(game))}</span>
     {winner&&<span className="compare-game-winner" role="img" aria-label={winner.name+' won'} title={winner.name+' won'}>
       <PlayerJersey name={winner.name} appearance={playerAppearance(winner)} decorative/>
     </span>}
     <b>{s[side]}–{s[other]}</b><ArrowUpRight size={13}/>
   </Link></li>;
 })}</ul>;
}
const meetingDate = dateFormatter({month:'short',day:'numeric'});

function StatRow({label,left,right,values,lower=false,bars=true}:{label:string;left:string;right:string;values?:[number|null,number|null];lower?:boolean;bars?:boolean}){
 const [a,b]=values??[null,null];
 const comparable=a!==null&&b!==null;
 const leader=comparable&&left!==right&&a!==b ? (a>b)!==lower?'a':'b' : null;
 // A negative goal margin should never look like a lead of the same size.
 const maximum=comparable?Math.max(a,b):0;
 const scale=bars&&comparable&&Math.min(a,b)>=0&&maximum>0;
 const value=(side:'a'|'b',text:string,n:number|null)=>(
   <strong data-side={side} data-leading={leader===side||undefined}>
     {text}
     {leader===side&&<Check role="img" aria-label="Advantage" size={14} strokeWidth={3}/>}
     {scale&&n!==null&&<span className="compare-meter" aria-hidden="true"><i style={{width:n/maximum*100+'%'}}/></span>}
   </strong>
 );
 return <div className="compare-stat">
   {value('a',left,a)}<span>{label}</span>{value('b',right,b)}
 </div>;
}
export function Compare(){
 const {games,rivalries,players=[]}=useStore(),profile=useProfile(),[params,setParams]=useSearchParams();
 const [filters,setFilters]=useState(false);
 const [picking,setPicking]=useState<'a'|'b'|null>(null),[search,setSearch]=useState('');
 const [visibleGames,setVisibleGames]=usePageState('comparison-limit',6);
 const people=useMemo(()=>allPlayers(rivalries.filter(r=>!r.deleted_at),players).sort((a,b)=>a.name.localeCompare(b.name)),[rivalries,players]);
 const left=people.find(p=>matchesProfile(p,params.get('a')))??people.find(p=>matchesProfile(p,profile))??people[0];
 const format=params.get('format')==='team'?'team':'solo',perGame=params.get('scale')!=='total';
 const defaultOpponent=useMemo(()=>{
  const counts=new Map<string,number>();
  const size=format==='team'?2:1;
  const played=new Map<string,number>();
  for(const g of games)if(g.ended_at&&!g.deleted_at&&Date.parse(g.ended_at)<=Date.now())
    played.set(g.rivalry_id,(played.get(g.rivalry_id)??0)+1);
  for(const r of rivalries.filter(r=>!r.deleted_at&&sidePlayers(r,'a').length===size&&sidePlayers(r,'b').length===size))for(const side of ['a','b'] as const)if(sidePlayers(r,side).some(p=>p.id===left?.id)){
   const count=played.get(r.id)??0;
   for(const p of sidePlayers(r,otherSide(side)))counts.set(p.id,(counts.get(p.id)??0)+count);
  }
  return [...people].filter(p=>p.id!==left?.id).sort((a,b)=>(counts.get(b.id)??0)-(counts.get(a.id)??0)||a.name.localeCompare(b.name))[0];
 },[people,rivalries,games,left?.id,format]);
 const right=people.find(p=>matchesProfile(p,params.get('b'))&&p.id!==left?.id)??defaultOpponent;
 const period=params.get('period')==='week'?'week':params.get('period')==='month'?'month':'all';
 const tab=params.get('view')==='overall'?'overall':params.get('view')==='common'?'common':'h2h';
 const now=Date.now();
 const model=useMemo(()=>comparePlayers(games,rivalries,left?.id??'',right?.id??'',period,format,now),[games,rivalries,left?.id,right?.id,period,format,now]);
 const elo=useElo();
 const schedules=useSinglesSchedule();
 const update=(key:string,value:string)=>{const next=new URLSearchParams(params);if(left)next.set('a',left.id);if(right)next.set('b',right.id);next.set(key,value);setParams(next);setVisibleGames(6);};
 function choose(player:Player){if(!picking)return;const next=new URLSearchParams(params);next.set('a',left?.id??player.id);next.set('b',right?.id??'');if((picking==='a'?right?.id:left?.id)===player.id){next.set(picking==='a'?'b':'a',picking==='a'?left?.id??'':right?.id??'');}next.set(picking,player.id);setParams(next);setPicking(null);setSearch('');setVisibleGames(6);}
 if(!left||!right)return <section className="compare-page"><h1>Compare</h1><p>Add two players to start a comparison.</p><Link to="/players">Go to players</Link></section>;
 const kits=[playerAppearance(left),playerAppearance(right)],scope=tab==='h2h'?model.h2h:model;
 const l=scope.left,r=scope.right;
 const ls=schedules.get(left.id),rs=schedules.get(right.id);
 const periodLabel=period==='all'?'All time':period==='week'?`Since ${leagueDays(now)[0]}`:'This month';
 const count=(s:ComparisonStats,key:'goals'|'dunks'|'banks'|'ownGoals')=>perGame?(s.scoringGames?s[({goals:'rateGoals',dunks:'rateDunks',banks:'rateBanks',ownGoals:'rateOwnGoals'} as const)[key]]/s.scoringGames:null):s[key];
 const countText=(n:number|null)=>n===null?'—':perGame?n.toFixed(2):n.toLocaleString();
 const totalMeetings=model.h2h.left.played;
 const lead=model.h2h.left.wins-model.h2h.right.wins;
 return <section className="compare-page" data-matching-kits={kits[0].color.toLowerCase()===kits[1].color.toLowerCase()||undefined} style={{'--compare-a':kits[0].color,'--compare-b':kits[1].color} as CSSProperties}>
  <header className="compare-heading"><h1>Compare</h1>
    <button className="compare-filter-toggle" aria-expanded={filters} aria-controls="comparison-filters" onClick={()=>setFilters(v=>!v)}>
      <SlidersHorizontal size={15}/>{format==='solo'?'1v1':'2v2'} · {periodLabel}{!perGame?' · Totals':''}
    </button>
  </header>
  <div className="compare-controls compare-filter-panel" id="comparison-filters" hidden={!filters}>
    <div className="compare-period"  role="group" aria-label="Comparison period">{[['all','All time'],['week','This week'],['month','This month']].map(([id,label])=><button key={id} aria-pressed={period===id} onClick={()=>update('period',id)}>{label}</button>)}</div>
    <div className="compare-options"><div role="group" aria-label="Comparison format">{[['solo','1v1'],['team','2v2']].map(([id,label])=><button key={id} aria-pressed={format===id} onClick={()=>update('format',id)}>{label}</button>)}</div><div role="group" aria-label="Comparison scale"><button aria-pressed={perGame} onClick={()=>update('scale','game')}>Per game</button><button aria-pressed={!perGame} onClick={()=>update('scale','total')}>Totals</button></div></div>
  </div>
  <div className="compare-stage" key={`${left.id}:${right.id}`}>
   {[left,right].map((player,i)=><div className={`compare-contender contender-${i===0?'a':'b'}`} key={player.id}>
    <button className="compare-player-pick" onClick={()=>{setPicking(i===0?'a':'b');setSearch('');}} aria-label={`Change ${i===0?'left':'right'} player: ${player.name}`}>
     <div className="compare-big-jersey"><PlayerJersey name={player.name} appearance={kits[i]} decorative/></div><h2>{player.name}<ChevronDown size={18}/></h2>
    </button><Link className="compare-profile" to={`/players/${encodeURIComponent(player.id)}`}>Player profile <ArrowUpRight size={13}/></Link>
   </div>)}
   <div className="compare-duel"><span>Head-to-head wins</span><div className="compare-duel-score" aria-label={`${left.name} ${model.h2h.left.wins} wins, ${right.name} ${model.h2h.right.wins} wins`}><strong>{model.h2h.left.wins}</strong><span>–</span><strong>{model.h2h.right.wins}</strong></div><b>{totalMeetings?lead===0?'All square':`${lead>0?left.name:right.name} leads by ${Math.abs(lead)}`:'Yet to meet'}</b><small>{totalMeetings} {totalMeetings===1?'meeting':'meetings'}{model.h2h.left.draws?` · ${model.h2h.left.draws} drawn`:''} · {periodLabel.toLowerCase()}</small><button className="compare-swap" aria-label="Swap players" onClick={()=>{const next=new URLSearchParams(params);next.set('a',right.id);next.set('b',left.id);setParams(next);}}><ArrowLeftRight size={17}/></button></div>
   {totalMeetings>0&&<div className="compare-balance" aria-hidden="true"><i style={{flex:model.h2h.left.wins}}/><i style={{flex:model.h2h.right.wins}}/></div>}
  </div>
  <div className="compare-controls"><nav aria-label="Comparison view">{[['h2h','Head to head'],['overall','Overall'],['common','Common opponents']].map(([id,label])=><button key={id} aria-current={tab===id?'page':undefined} onClick={()=>update('view',id)}>{label}</button>)}</nav></div>
  {tab==='overall'&&format==='solo'&&<CompareStakes fit={elo.fit} left={left} right={right}/>}
  {tab!=='common'?<>
   {tab==='overall'?<CompareForm left={l} right={r} players={[left,right]}/>:totalMeetings>0&&
    <div className="compare-latest" aria-label="Latest head-to-head scores">
      <span>Latest {Math.min(5,totalMeetings)}</span>
      {l.entries.slice(0,5).map(({game,side})=>{
        const result=score(game.goals),a=result[side],b=result[otherSide(side)];
        const summary=left.name+' '+a+'–'+b+' '+right.name+' · '+gameDate(game.ended_at!);
        return <Link key={game.id} to={'/game/'+game.id} title={summary} aria-label={summary} data-side={a===b?'draw':a>b?'a':'b'}>
          {a===b?<span className="compare-draw">Draw</span>:<PlayerJersey name={a>b?left.name:right.name} appearance={kits[a>b?0:1]} decorative/>}
          <span><b>{a}</b>–<b>{b}</b></span>
          <small>{meetingDate(game.ended_at!)}</small>
        </Link>;
      })}
    </div>}
   <div className="compare-stat-heading"><span><PlayerJersey name={left.name} appearance={kits[0]} decorative/><b>{left.name}</b><small>{l.played} games</small></span><h2>{tab==='h2h'?'Against each other':'Against the field'}</h2><span><PlayerJersey name={right.name} appearance={kits[1]} decorative/><b>{right.name}</b><small>{r.played} games</small></span></div>
   <div className="compare-stats" aria-label="Player statistics">
    <StatRow label="Record" left={records(l)} right={records(r)}/>
    <StatRow label="Win rate" left={pct(l.winRate)} right={pct(r.winRate)} values={[l.winRate,r.winRate]}/>
    {tab==='overall'&&format==='solo'&&period==='all'&&<>
     <StatRow label="Strength of schedule" left={scheduleRank(ls)} right={scheduleRank(rs)} values={[ls?.rank??null,rs?.rank??null]} lower bars={false}/>
     <StatRow label="Avg. opponent Elo" left={opponentElo(ls)} right={opponentElo(rs)} values={[ls?.average??null,rs?.average??null]}/>
    </>}
   {(l.unknownGoals>0||r.unknownGoals>0)&&<details className="compare-coverage"><summary>Scorer coverage: {l.scoringGames}/{l.played} and {r.scoringGames}/{r.played} complete games</summary><p>{left.name}: {l.unknownGoals} side goals without a scorer. {right.name}: {r.unknownGoals}. Personal totals include recorded scorers only; personal per-game rates use fully attributed games. Conceded goals and records use every game.</p></details>}
    <StatRow label={`Goals${perGame?' / game':''}`} left={countText(count(l,'goals'))} right={countText(count(r,'goals'))} values={[count(l,'goals'),count(r,'goals')]}/>
    <StatRow label={`${format==='team'?'Team conceded':'Conceded'}${perGame?' / game':''}`} left={l.played?perGame?decimal(l.against/l.played):String(l.against):'—'} right={r.played?perGame?decimal(r.against/r.played):String(r.against):'—'} values={[l.played?l.against/(perGame?l.played:1):null,r.played?r.against/(perGame?r.played:1):null]} lower/>
    {format==='solo'&&<StatRow label="Goals / minute" left={decimal(l.gpm,2)} right={decimal(r.gpm,2)} values={[l.gpm,r.gpm]}/>}
    <StatRow label="Avg. score margin" left={margin(l.averageMargin)} right={margin(r.averageMargin)} values={[l.averageMargin,r.averageMargin]} bars={false}/>
    {(['dunks','banks','ownGoals'] as const).map(key=><StatRow key={key} label={`${key==='ownGoals'?'Own goals':key==='dunks'?'Dunks':'Banks'}${perGame?' / game':''}`} left={countText(count(l,key))} right={countText(count(r,key))} values={[count(l,key),count(r,key)]} lower={key==='ownGoals'}/>)}
   </div>
   <CompareStyle left={l} right={r} players={[left,right]}/>
   {format==='solo'&&<div className="compare-insight-spread">{tab==='overall'&&<CompareDivisions left={l} right={r} players={[left,right]} period={periodLabel}/>}<ComparePressure left={l} right={r} players={[left,right]} perGame={perGame}/></div>}
   {format==='solo'&&<CompareRecords left={l} right={r} players={[left,right]}/>}
   {tab==='overall'&&<section className="compare-rating"><h2>Current Elo</h2><div>{[left,right].map(player=>{const row=elo.rows.find(e=>e.player.id===player.id);return <Link key={player.id} to="/elo?mode=all"><span>{player.name}</span><strong>{row&&row.played?eloNumber(row.rating):'—'}</strong><small>{row&&row.played?`Peak ${eloNumber(row.peak)} · all games`:'Play a 1v1 to be ranked'} <ArrowUpRight size={12}/></small></Link>;})}</div></section>}
   {tab==='h2h'&&<section className="compare-meetings"><header><h2>The meetings</h2>{totalMeetings>0&&<span>{left.name} vs {right.name}</span>}</header>{totalMeetings?<><Games entries={model.h2h.left.entries.slice(0,visibleGames)} label="Head-to-head games" opponent={right}/>{totalMeetings>visibleGames&&<button className="compare-more" onClick={()=>setVisibleGames(n=>n+6)}>Show more meetings</button>}</>:<p>No meetings in this period and format.</p>}</section>}
  </>:<section className="compare-common"><div className="compare-stat-heading"><span><b>{left.name}</b></span><h2>Same opposition</h2><span><b>{right.name}</b></span></div>{model.common.length?model.common.map(common=><details key={common.player.id} className="compare-opponent"><summary><span><strong>{records(common.left)}</strong><small>{pct(common.left.winRate)} wins · {common.left.played} games</small><small>{countText(count(common.left,'goals'))} goals{perGame?' / game':''}</small>{common.left.unknownGoals>0&&<small>{common.left.scoringGames} fully scored games</small>}</span><span className="compare-common-player"><PlayerJersey name={common.player.name} appearance={playerAppearance(common.player)} decorative/><b>{common.player.name}</b><ChevronDown size={14}/></span><span><strong>{records(common.right)}</strong><small>{pct(common.right.winRate)} wins · {common.right.played} games</small><small>{countText(count(common.right,'goals'))} goals{perGame?' / game':''}</small>{common.right.unknownGoals>0&&<small>{common.right.scoringGames} fully scored games</small>}</span></summary><div className="compare-common-games"><div><h3>{left.name} vs {common.player.name}</h3><Games entries={common.left.entries} opponent={common.player} label={`${left.name} against ${common.player.name}`}/></div><div><h3>{right.name} vs {common.player.name}</h3><Games entries={common.right.entries} opponent={common.player} label={`${right.name} against ${common.player.name}`}/></div></div></details>):<p className="compare-empty">No shared opponents in this period and format.</p>}</section>}
  {picking&&<Dialog title="Choose a player" onClose={()=>setPicking(null)} closeOnBackdrop className="compare-picker"><SearchField className="compare-search" label="Find player" placeholder="Find player…" value={search} onChange={setSearch}/><div className="compare-picker-grid">{people.filter(p=>p.name.toLowerCase().includes(search.toLowerCase())).map(player=><button key={player.id} aria-pressed={player.id===(picking==='a'?left.id:right.id)} onClick={()=>choose(player)}><PlayerJersey name={player.name} appearance={playerAppearance(player)} decorative/><b>{player.name}</b></button>)}</div>{!people.some(p=>p.name.toLowerCase().includes(search.toLowerCase()))&&<p className="compare-empty">No players match “{search}”.</p>}</Dialog>}
 </section>;
}
