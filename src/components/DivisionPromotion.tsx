import { Link } from 'react-router-dom';
import { ChevronRight, ChevronsUp } from 'lucide-react';
import { D1_RISK } from '../lib/divisionRecords';
import { SEASON_ONE_START } from '../lib/seasons';
import { useStore } from '../lib/store';
import { playoffState } from '../lib/playoffSeries';
import { PlayerJersey } from './PlayerJersey';
import './division-promotion.css';

export function DemotionRule() {
  return <>D1 players are at risk of demotion below <strong>{D1_RISK.vsD2}% against D2</strong> or <strong>{D1_RISK.vsD1}% against D1</strong>. Each cutoff requires {D1_RISK.minGames} singles against that division. Games against Andrew don’t count toward the D1 win rate or minimum.</>;
}

export function PromotionBanner({now,panel=false}:{now:number;panel?:boolean}) {
  const store=useStore();
  if(now>=SEASON_ONE_START)return null;
  const state=playoffState(store);
  if(!state)return null;
  const {winner,series,live,next}=state;
  const [a,b]=series.wins;
  const status=winner ? 'Won '+Math.max(a,b)+'–'+Math.min(a,b)+' · See series and D1 wins' :
    live ? 'Game '+next+' live' : next===1 ? 'Best of seven · One D1 spot' : 'Game '+next+' up next';
  return <Link className={panel?'promotion-panel':'promotion-banner'} to="/promotion">
    <span className="playoff-kits">{winner?<PlayerJersey name={winner.name} decorative/>:
      <><PlayerJersey name="aiden" decorative/><PlayerJersey name="frank" decorative/></>}</span>
    <span className="playoff-tease">
      <strong>{winner ? winner.name+' is going up to D1!' : 'Aiden '+(a+b?a+'–'+b:'vs')+' Frank'}</strong>
      <small>{status}</small>
    </span>
    <b><ChevronsUp size={16}/>{winner?'Recap':'D1 playoff'}<ChevronRight size={16}/></b>
  </Link>;
}
