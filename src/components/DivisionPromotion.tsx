import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, ChevronsUp } from 'lucide-react';
import { D1_RISK, type DivisionMatch, type DivisionRecord } from '../lib/divisionRecords';
import { SEASON_ONE_START } from '../lib/seasons';
import { useStore } from '../lib/store';
import { dateFormatter } from '../lib/time';
import { PlayerJersey } from './PlayerJersey';
import './division-promotion.css';

// Anchor the announcement to the actual clincher. Later rematches don't replace it.
const clincher = '24203d3c-9aa3-407b-bd8a-def8d9304da6';
const date = dateFormatter({ month:'short', day:'numeric' });

const headline = 'SMELLS LIKE PROMOTION';
const subtitle = 'claude + andrew win in 24hrs';

export function DemotionRule() {
  return <>D1 players are at risk of demotion below <strong>{D1_RISK.vsD2}% against D2</strong> or <strong>{D1_RISK.vsD1}% against D1</strong>. Each cutoff requires {D1_RISK.minGames} singles against that division. Games against Andrew don’t count toward the D1 win rate or minimum.</>;
}

export function PromotionBanner({now}:{now:number}) {
  const {games}=useStore();
  if(now>=SEASON_ONE_START || !games.some(g=>g.id===clincher && !g.deleted_at && g.ended_at && Date.parse(g.ended_at)<=now))return null;
  return <Link to="/divisions" className="promotion-banner">
    <PlayerJersey name="aiden" decorative/>
    <strong>{headline}</strong>
    <span>{subtitle}</span>
    <b>Divisions <ChevronRight size={15} aria-hidden="true"/></b>
  </Link>;
}

function promotionRun(matches:DivisionMatch[]) {
  const index=matches.findIndex(m=>m.game.id===clincher && m.result==='Win');
  if(index<0)return null;
  const run=matches.slice(index).reverse();
  const firsts=new Map<string,DivisionMatch>();
  for(const match of run) {
    if(match.result==='Win'&&!firsts.has(match.opponent.id))firsts.set(match.opponent.id,match);
  }
  return [...firsts.values()];
}

export function PromotionPanel({d2}:{d2:DivisionRecord[]}) {
  const aiden=d2.find(r=>r.player.name.trim().toLowerCase()==='aiden');
  const run=aiden && promotionRun(aiden.matches);
  if(!run)return null;
  return <section className="promotion-panel" aria-label="Aiden’s promotion">
    <div className="promotion-crest" aria-hidden="true">
      <PlayerJersey name="aiden" decorative/>
      <ChevronsUp size={22} strokeWidth={3}/>
    </div>
    <div className="promotion-copy">
      <div>Aiden · D2 <ArrowUpRight size={14} aria-hidden="true"/> D1 · {date(SEASON_ONE_START)}</div>
      <h2>{headline}</h2>
      <p>{subtitle}</p>
    </div>
    <div className="promotion-wins">
      {run.map(({game,opponent,playerScore,opponentScore})=>
        <Link key={game.id} to={'/game/'+game.id} aria-label={`Aiden beat ${opponent.name} ${playerScore}–${opponentScore}, ${date(game.ended_at!)}`}>
          <span>{date(game.ended_at!)} <ArrowUpRight size={12} aria-hidden="true"/></span>
          <strong>{playerScore}–{opponentScore}</strong>
          <span><PlayerJersey name={opponent.name} decorative/>{opponent.name}</span>
        </Link>)}
    </div>
  </section>;
}
