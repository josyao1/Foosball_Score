import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Laptop } from 'lucide-react';
import { PlayerJersey } from '../components/PlayerJersey';
import { GoalBall } from '../components/GoalBall';
import './opening.css';

export function Curtains(){
  return <span className="stage-curtains" aria-hidden="true"><i/><i/></span>;
}

// Mount the book only after Next so ticker timers and keyboard shortcuts wait too.
export function Opening({player,children,home=false}:{player?:string;children:ReactNode;home?:boolean}){
  const [started,setStarted]=useState(false);
  if(started)return children;
  return <main className="wrapped-opening">
    {home && <a className="stage-home" href="/"><ArrowLeft size={17}/> Home</a>}
    <span className="stage-beam"/>
    <div className="stage-billing">
      <div className="stage-rod">
        {player?<PlayerJersey name={player} decorative/>:<GoalBall/>}
      </div>
      <strong>{player||'League Wrapped'}</strong>
      <span className="stage-season">Season <span className="season-zero">0</span>{player?' Wrapped':''}</span>
      <button onClick={()=>setStarted(true)}>Next <ArrowRight size={18}/></button>
    </div>
    <Curtains/>
    <span className="stage-tip"><Laptop size={17}/>Best viewed on a laptop</span>
  </main>;
}
