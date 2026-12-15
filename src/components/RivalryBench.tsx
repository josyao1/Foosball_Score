import {ArrowLeftRight, Check, ChevronRight, Plus, X} from 'lucide-react';
import type {Player} from '../lib/types';
import {PlayerJersey} from './PlayerJersey';
import {playerAppearance} from '../lib/playerAppearance';
import './rivalry-bench.css';

import type {GameFormat as RivalryFormat, Rosters as RivalryRosters} from '../lib/gameStart';
export type {RivalryFormat, RivalryRosters};
type Team = keyof RivalryRosters;

export const RIVALRY_CAPACITIES:Record<RivalryFormat,Record<Team,number>>={
  '1v1':{Black:1,White:1},'1v2':{Black:1,White:2},'2v1':{Black:2,White:1},'2v2':{Black:2,White:2},
};
const teams:Team[]=['Black','White'];
export function RivalryBench({players,rosters,onChange,onSwap,busy,format}:{onSwap?:()=>void;players:Player[];rosters:RivalryRosters;onChange:(rosters:RivalryRosters)=>void;busy:boolean;format:RivalryFormat}) {
  const capacity=RIVALRY_CAPACITIES[format];
  const nextSide=teams.find(side=>rosters[side].length<capacity[side]);
  function remove(side:Team,id:string) {
    if(busy)return;
    onChange({...rosters,[side]:rosters[side].filter(member=>member!==id)});
  }
  function choose(id:string) {
    if(busy)return;
    const previousSide=teams.find(side=>rosters[side].includes(id));
    if(previousSide){remove(previousSide,id);return;}
    if(nextSide)onChange({...rosters,[nextSide]:[...rosters[nextSide],id]});
  }
  const tuckedAway=players.filter(player=>player.name.trim().toLowerCase()==='emos');
  const mainPlayers=players.filter(player=>player.name.trim().toLowerCase()!=='emos');
  const playerTile=(player:Player)=>{
    const selected=teams.find(side=>rosters[side].includes(player.id));
    return <button type="button" key={player.id} data-side={selected?.toLowerCase()}
      className={'bench-player'+(selected?' is-selected':'')} aria-label={`Select ${player.name}`} aria-pressed={Boolean(selected)} disabled={busy || (!selected&&!nextSide)} onClick={()=>choose(player.id)}>
      <PlayerJersey name={player.name} appearance={playerAppearance(player)} decorative/>
      <span>{player.name}</span><small>{selected&&<><Check size={11} aria-hidden="true"/>{selected}</>}</small>
    </button>;
  };
  return <div className="rivalry-bench">
    <div className="bench-sides">
      {teams.map(side=><section key={side} data-side={side.toLowerCase()} className={'bench-side'+(nextSide===side?' is-target':'')} aria-label={`${side} lineup`}>
        <div className="bench-side-heading"><i className={'bench-kit-dot '+side.toLowerCase()} aria-hidden="true"/>{side}</div>
        <div className="bench-selected">
          {rosters[side].map(id=>{const player=players.find(p=>p.id===id);if(!player)return null;
            return <button type="button" className="bench-member" key={id} disabled={busy} aria-label={`Remove ${player.name} from ${side}`} onClick={()=>remove(side,id)}>
              <PlayerJersey name={player.name} appearance={playerAppearance(player)} decorative/>
              <span>{player.name}</span><X className="bench-remove" size={14} aria-hidden="true"/>
            </button>;
          })}
          {Array.from({length:Math.max(0,capacity[side]-rosters[side].length)},(_,index)=>{
            const order=(side==='White'?capacity.Black:0)+rosters[side].length+index+1;
            return <div key={index} className="bench-empty" aria-label={`Player ${order} on ${side}`}><Plus size={17} aria-hidden="true"/><span>Player {order}</span></div>;
          })}
        </div>
      </section>)}
      {onSwap ? <button type="button" className="bench-swap" aria-label="Swap Black and White" title="Swap Black and White"
        disabled={busy || (!rosters.Black.length && !rosters.White.length && capacity.Black===capacity.White)}
        onClick={onSwap}><ArrowLeftRight size={18} aria-hidden="true"/></button>
        : <span className="bench-versus" aria-hidden="true">vs</span>}
    </div>
    <div className="bench-caption" aria-live="polite">{nextSide?`Pick player ${(nextSide==='White'?capacity.Black:0)+rosters[nextSide].length+1} · ${nextSide.toLowerCase()}`:'Lineup ready'}</div>
    <div className="bench-players" role="group" aria-label="Player jerseys">
      {mainPlayers.map(playerTile)}
    </div>
    {tuckedAway.length>0&&<details className="bench-more">
      <summary><ChevronRight size={13} aria-hidden="true"/>More</summary>
      <div className="bench-players" role="group" aria-label="Additional player jerseys">{tuckedAway.map(playerTile)}</div>
    </details>}

  </div>;
}
