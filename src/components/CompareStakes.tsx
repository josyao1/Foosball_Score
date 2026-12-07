import { useMemo,useState } from 'react';
import { eloDelta,eloNumber,type eloRatings } from '../lib/elo';
import { projectSoloElo } from '../lib/eloProjection';
import type { Player } from '../lib/types';
export function CompareStakes({fit,left,right}:{fit:ReturnType<typeof eloRatings>['fit'];left:Player;right:Player}){
 const [loser,setLoser]=useState(8);
 const preview=useMemo(()=>projectSoloElo(fit,left.id,right.id,10-loser),[fit,left.id,right.id,loser]);
 if(!preview)return null;
 return <section className="compare-stakes" aria-label="Hypothetical Elo stakes">
  <header><div><h2>What’s at stake?</h2><span>Next 1v1 · current all-games Elo</span></div><div className="stakes-scores" role="group" aria-label="Hypothetical final score">{[[8,'Close'],[5,'Clear win'],[0,'Shutout']].map(([n,label])=><button key={n} aria-label={`10–${n} ${label}`} aria-pressed={loser===n} onClick={()=>setLoser(Number(n))}><b>10–{n}</b><small>{label}</small></button>)}</div></header>
  <div className="stakes-expectation"><span><b>{left.name}</b> {Math.round(preview.expected*100)}%</span><small>Model expectation</small><span>{Math.round((1-preview.expected)*100)}% <b>{right.name}</b></span><div aria-hidden="true"><i style={{width:`${preview.expected*100}%`}}/><i style={{width:`${(1-preview.expected)*100}%`}}/></div></div>
  <div className="stakes-outcomes">{[{winner:left,changes:preview.leftWins},{winner:right,changes:preview.rightWins}].map(({winner,changes})=><div key={winner.id} className="stakes-scenario"><h3>If {winner.name} wins <span>10–{loser}</span></h3><div>{[left,right].map((player,i)=><div key={player.id}><span>{player.name}</span><strong className={changes[i].delta>=0?'elo-positive':'elo-negative'}>{eloDelta(changes[i].delta)}</strong><small>{eloNumber(changes[i].before)} → {eloNumber(changes[i].after)}</small></div>)}</div></div>)}</div>
  <details className="stakes-reason"><summary>How this is calculated</summary><p>{'model' in fit&&fit.model==='hybrid'?'The players’ current frozen-plus-chronological Elo determines the win probability. K = 32, adjusted for margin and format, then only these participants gain or lose points. Past games are not refitted.': 'A hypothetical result is added to the league history and the legacy model is refitted.'} This {10-loser}-goal margin gets {preview.marginWeight.toFixed(2)}× weight; 1v1 gets full format weight.</p><p>This preview always uses current all-games ratings, regardless of the period above. It saves nothing; another result or a different score can change the projection.</p></details>
 </section>;
}
