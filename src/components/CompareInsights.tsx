import { Link } from 'react-router-dom';
import { comparisonStats,type ComparisonStats } from '../lib/playerComparison';
import { playerDivision } from '../lib/divisions';
import { sidePlayers } from '../lib/participants';
import { otherSide,type Player } from '../lib/types';
import { clock,score } from '../lib/stats';

function WinRing({wins,total,label}:{wins:number;total:number;label:string}){
 const rate=total?wins/total*100:null;
 return <div className="compare-win-ring"><svg viewBox="0 0 80 80" role="img" aria-label={`${label}: ${rate===null?'no decided games':`${Math.round(rate)}% wins`}`}><circle cx="40" cy="40" r="33" className="ring-track"/><circle cx="40" cy="40" r="33" className="ring-fill" pathLength="100" strokeDasharray={`${rate??0} 100`} transform="rotate(-90 40 40)"/><text x="40" y="45" textAnchor="middle">{rate===null?'—':`${Math.round(rate)}%`}</text></svg></div>;
}
export function CompareDivisions({left,right,players,period}:{left:ComparisonStats;right:ComparisonStats;players:[Player,Player];period:string}){
 const stats=[left,right];
 return <section className="compare-divisions"><header><h2>Across divisions</h2><span>{period} · 1v1</span></header><div className="division-player-names"><b>{players[0].name}</b><b>{players[1].name}</b></div>{(['d1','d2'] as const).map(division=>{
  const records=stats.map(s=>comparisonStats(s.entries.filter(e=>sidePlayers(e.rivalry,otherSide(e.side)).every(p=>playerDivision(p,Date.parse(e.game.ended_at!))===division))));
  return <div className="division-duel" key={division}>{records.map((r,i)=><div className={`division-side division-side-${i}`} key={i}><WinRing wins={r.wins} total={r.wins+r.losses} label={`${players[i].name} against Division ${division==='d1'?1:2}`}/><span><strong>{r.wins}W–{r.losses}L</strong><small>{r.played} {r.played===1?'game':'games'}{r.draws?` · ${r.draws} drawn`:''}</small></span></div>)}<span className="division-medal"><small>Against</small><b>D{division==='d1'?1:2}</b></span></div>;
 })}</section>;
}
export function CompareForm({left,right,players}:{left:ComparisonStats;right:ComparisonStats;players:[Player,Player]}){
 return <section className="compare-form"><header><h2>How they’re arriving</h2><span>Latest five · newest first</span></header><div>{[left,right].map((s,i)=><div className="compare-form-player" key={players[i].id}><h3>{players[i].name}</h3><div className="compare-form-tape">{s.entries.slice(0,5).map(e=>{const goals=score(e.game.goals),a=goals[e.side],b=goals[otherSide(e.side)],outcome=a>b?'W':a<b?'L':'D';return <Link key={e.game.id} to={`/game/${e.game.id}`} data-result={outcome} aria-label={`${players[i].name}: ${outcome==='W'?'won':outcome==='L'?'lost':'drew'} ${a}–${b} vs ${sidePlayers(e.rivalry,otherSide(e.side)).map(p=>p.name).join(' & ')}`}><b>{outcome}</b><small>{a}–{b}</small></Link>;})}{!s.played&&<span>No games in this selection</span>}</div></div>)}</div></section>;
}
export function CompareStyle({left,right,players}:{left:ComparisonStats;right:ComparisonStats;players:[Player,Player]}){
 return <section className="compare-style"><header><h2>Scoring signatures</h2><span>Share of recorded goals</span></header><div>{[left,right].map((s,i)=><div key={players[i].id} className={`signature signature-${i}`}><h3>{players[i].name}</h3><svg viewBox="0 0 260 250" role="img" aria-label={`${players[i].name} scoring by rung`}><rect x="9" y="9" width="242" height="232" rx="20" className="pitch-edge"/><path d="M10 125H250M105 10V24H155V10M105 240V226H155V240" className="pitch-mark"/><circle cx="130" cy="125" r="25" className="pitch-mark"/>{(['attacker','middle','defender','goalie'] as const).map((rung,n)=>{const count=[3,5,2,3][n],share=s.goals?s.rungs[rung]/s.goals*100:null,y=42+n*53;return <g key={rung}><text x="24" y={y-8} className="pitch-label">{rung[0].toUpperCase()+rung.slice(1)}</text><line x1="24" x2="181" y1={y+10} y2={y+10} className="pitch-rod"/>{Array.from({length:count},(_,k)=><rect key={k} x={52+k*(105/Math.max(1,count-1))} y={y} width="8" height="20" rx="4" className="pitch-player"/>)}<text x="233" y={y+16} textAnchor="end" className="pitch-percent">{share===null?'—':`${Math.round(share)}%`}</text></g>;})}</svg><small>{s.goals} personally recorded goals</small></div>)}</div></section>;
}
export function ComparePressure({left,right,players,perGame}:{left:ComparisonStats;right:ComparisonStats;players:[Player,Player];perGame:boolean}){
 const stats=[left,right];
 return <section className="compare-pressure"><header><h2>When it gets interesting</h2></header><div className="pressure-names"><b>{players[0].name}</b><b>{players[1].name}</b></div>
  <div className="pressure-duel">{stats.map((s,i)=><div key={i}><WinRing wins={s.closeWins} total={s.closeGames} label={`${players[i].name} in two-goal games`}/><small>{s.closeWins} wins / {s.closeGames} games</small></div>)}<h3>Two-goal<br/>finishes</h3></div>
  <div className="pressure-facts">{stats.map((s,i)=><div key={i}><strong>{s.openingGames?`${Math.round(s.openingWins/s.openingGames*100)}%`:'—'}</strong><small>{s.openingWins} / {s.openingGames} games</small></div>)}<h3>Wins after<br/>scoring first</h3></div>
  <div className="pressure-facts">{stats.map((s,i)=><div key={i}><strong>{perGame?s.played?(s.comebackWins/s.played).toFixed(2):'—':s.comebackWins}</strong></div>)}<h3>Comeback wins{perGame?<><br/>per game</>:null}<small>From 3+ goals down</small></h3></div>

 </section>;
}

export function CompareRecords({left,right,players}:{left:ComparisonStats;right:ComparisonStats;players:[Player,Player]}){
 const stats=[left,right];
 return <section className="compare-record-strip"><h2>The record book</h2><div className="pressure-records">{stats.map((s,i)=><div key={i}><h3>{players[i].name}</h3><span className="run-dots" aria-hidden="true">{Array.from({length:Math.min(10,s.biggestRun)},(_,n)=><i key={n}/>)}</span><b>{s.played?`${s.biggestRun} straight`:'—'}</b><small>Longest scoring run</small><span className="quickest-record"><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="18" r="11"/><path d="M12 3h8M16 3v4M16 11v7l5 3"/></svg><span><b>{s.quickest===null?'—':clock(s.quickest)}</b><small>Quickest win</small></span></span></div>)}</div></section>;
}
