import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { eloDelta, eloNumber, type EloGame, type EloPoint } from '../lib/elo';
import { eloExplanation } from '../lib/eloExplanation';
import { gameDate } from '../lib/time';
import { sidePlayers } from '../lib/participants';
import { score } from '../lib/stats';
import { playerAppearance } from '../lib/playerAppearance';
import { PlayerJersey } from './PlayerJersey';

export function EloExplanation({impact,playerId}:{impact:EloGame;playerId:string}){
 const reason=eloExplanation(impact,playerId);
 if(!reason)return <p className="elo-why-note">You didn’t play this game. Its result changed the strength of the league’s opponent network, so your earlier results were re-evaluated.</p>;
 return <div className="elo-why-content"><p className="elo-why-verdict">{reason.outcome==='Draw'?'A shared result.':reason.outcome==='Win'?reason.expected<.45?'An upset against the favored side.':reason.expected>.55?'A win as the favorite.':'A win in a closely matched game.':reason.expected>.55?'A loss as the favorite.':reason.expected<.45?'A loss against the favored side.':'A loss in a closely matched game.'}</p>
  <div className="elo-expectation"><span>Pre-game expectation</span><strong>{Math.round(reason.expected*100)}%</strong><div aria-hidden="true"><i style={{width:`${reason.expected*100}%`}}/></div><small>{reason.opponents.map(p=>p.name).join(' & ')} · {eloNumber(reason.opponentRating)} {reason.doubles?'weighted ':reason.opponents.length>1?'average ':''}Elo before this game</small></div>
  {reason.doubles&&<p className="elo-why-note">The lower rating counts for 70% of each pair’s strength. {reason.doubles.meetings>0&&
    <>Ratings alone gave {reason.change.player.name}’s pair a {Math.round(reason.doubles.baseExpected*100)}% chance. The estimate also includes the last {reason.doubles.meetings===1?'meeting':reason.doubles.meetings+' meetings'} between these pairs.</>}</p>}
  <dl className="elo-why-factors"><div><dt>{reason.outcome==='Draw'?'Draw':`${reason.outcome} by ${reason.margin} ${reason.margin===1?'goal':'goals'}`}</dt><dd>{reason.marginWeight.toFixed(2)}× margin weight</dd></div><div><dt>{reason.format} result</dt><dd>{reason.formatWeight===1?'Full':`${reason.formatWeight*100}%`} format weight</dd></div></dl>
  {reason.extraPlayerAdjustment>0&&<p className="elo-why-note">The pair has a {reason.extraPlayerAdjustment}-point advantage in the pre-game expectation.</p>}
  <p className="elo-why-note">{impact.method==='standard'?'This is a fixed game-time Elo change: K = 32 × format weight × margin weight × (result − expected). The team swing is shared equally among teammates. No one outside the match changes rating.':'These inputs refit all results together. They aren’t separate point bonuses; the final change also depends on your existing results and opponents.'}</p>
 </div>;
}
export function EloHistoryEntry({point,impact,playerId}:{point:EloPoint;impact?:EloGame;playerId:string}){
 const reason=impact?eloExplanation(impact,playerId):null;
 const s=impact?score(impact.game.goals):null;
 return <li className="elo-history-entry"><Link to={`/game/${point.gameId}`}>
  <span className="elo-history-match">
   {impact&&<span className="elo-history-jerseys">{(reason?reason.opponents:sidePlayers(impact.rivalry,'a')).map(player=><PlayerJersey key={player.id} name={player.name} appearance={playerAppearance(player)} decorative/>)}</span>}
   <span><b>{reason?`vs ${reason.opponents.map(p=>p.name).join(' & ')}`:impact?`${impact.rivalry.player_a} vs ${impact.rivalry.player_b}`:gameDate(point.at)}</b><small>{reason?`${reason.outcome} ${reason.ownScore}–${reason.opponentScore}`:s?`${s.a}–${s.b} · opponent result`:!point.participated?'opponent result':''} · {gameDate(point.at)}</small><small>{eloNumber(point.before)} → {eloNumber(point.rating)}</small></span>
  </span><b className={point.delta>=.05?'elo-positive':point.delta<=-.05?'elo-negative':''}>{eloDelta(point.delta)}</b><ArrowUpRight size={15}/>
 </Link>{impact&&<details className="elo-why"><summary>Why this change?</summary><EloExplanation impact={impact} playerId={playerId}/></details>}</li>;
}
