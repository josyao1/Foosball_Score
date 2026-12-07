import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useElo } from '../lib/useElo';
import { projectLiveElo } from '../lib/eloProjection';
import { eloDelta, eloNumber } from '../lib/elo';
import { sidePlayers } from '../lib/participants';
import { playerName, type Rivalry, type Side } from '../lib/types';
import { PlayerJersey } from './PlayerJersey';

type Props={rivalry:Rivalry;scores:Record<Side,number>};
export function LiveEloStakes(props:Props){
 const [open,setOpen]=useState(false);
 return <details className="watch-stakes" onToggle={event=>setOpen(event.currentTarget.open)}>
  <summary><ChevronDown size={16} aria-hidden="true"/>Elo at stake</summary>
  {open&&<StakesContent {...props}/>}
 </details>;
}
function StakesContent({rivalry,scores}:Props){
 const {fit}=useElo();
 const preview=useMemo(()=>projectLiveElo(fit,rivalry,scores),[fit,rivalry,scores.a,scores.b]);
 if(!preview)return <p className="watch-stakes-note">Ratings aren’t available for this matchup yet.</p>;
 const players=[...sidePlayers(rivalry,'a'),...sidePlayers(rivalry,'b')];
 return <div className="watch-stakes-content">
  <div className="watch-stakes-scenarios">
   {([{side:'a',finish:preview.aFinal,changes:preview.leftWins},{side:'b',finish:preview.bFinal,changes:preview.rightWins}] as const).map(({side,finish,changes})=><section key={side} aria-label={`If ${playerName(rivalry,side)} wins`}>
    <header><h2>If {playerName(rivalry,side)} wins</h2><strong>{finish.a}–{finish.b}</strong></header>
    {players.map((player,i)=><div className="watch-stakes-player" key={player.id}>
     <PlayerJersey name={player.name} decorative/><span>{player.name}<small>{eloNumber(changes[i].before)} → {eloNumber(changes[i].after)}</small></span>
     <b className={changes[i].delta>=0?'elo-positive':'elo-negative'}>{eloDelta(changes[i].delta)}</b>
    </div>)}
   </section>)}
  </div>
  <p className="watch-stakes-note">Projects 10–5, then 10–8 once the losing side passes 5. Beyond 8, projects a two-goal win.</p>
 </div>;
}
