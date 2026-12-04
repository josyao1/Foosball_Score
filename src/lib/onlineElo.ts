import { ELO_RULES, eloMarginWeight, type EloMode } from './elo';
import { probability, RATING_SCALE } from './eloFit';
import { allPlayers, hasDistinctSides, sidePlayers } from './participants';
import { score } from './stats';
import type { Game, Player, Rivalry } from './types';

/** A sequential, uncertainty-aware Bradley–Terry rating preview.
 *
 * Each result updates only its participants from their PRE-GAME ratings.
 * Rather than refitting the entire historical match graph, approximate each
 * player's Gaussian posterior with a mean and diagonal precision. The
 * one-dimensional Newton solve is the exact mode for the new match with all
 * pre-game means and precisions frozen; its curvature adds confidence.
 *
 * No label, division or future result confers a bonus on past opponents.
 * Editing an old game still replays later games chronologically.
 */
export interface OnlineEloHistoryPoint {
  gameId:string; at:string; before:number; after:number; delta:number; expected:number;
}
export interface OnlineEloRow {
  player:Player; rating:number; rank:number; played:number; singlesPlayed:number;
  wins:number; losses:number; draws:number; history:OnlineEloHistoryPoint[];
}
type InternalRow = OnlineEloRow & {mean:number; precision:number};

export function onlineEloRatings(
  games:Game[], rivalries:Rivalry[], players:Player[]=[], mode:EloMode='all', now=Date.now(),
) {
  const active=rivalries.filter(r=>!r.deleted_at && hasDistinctSides(r) &&
    (['a','b'] as const).every(side=>{
      const members=sidePlayers(r,side);
      return members.length>=1 && members.length<=2 &&
        new Set(members.map(p=>p.id)).size===members.length;
    }));
  const parents=new Map(active.map(r=>[r.id,r]));
  const roster=allPlayers(active,players).sort((a,b)=>a.id.localeCompare(b.id));
  const priorPrecision=(RATING_SCALE/ELO_RULES.priorSigma)**2;
  const states=new Map(roster.map(player=>[player.id,{
    player,mean:0,precision:priorPrecision,rating:ELO_RULES.initial,rank:0,
    played:0,singlesPlayed:0,wins:0,losses:0,draws:0,history:[],
  } as InternalRow]));
  const completed=games.filter(game=>parents.has(game.rivalry_id) &&
    !game.deleted_at && game.ended_at &&
    Number.isFinite(Date.parse(game.started_at)) &&
    Date.parse(game.started_at)<=Date.parse(game.ended_at) &&
    Date.parse(game.ended_at)<=now)
    .sort((a,b)=>Date.parse(a.ended_at!)-Date.parse(b.ended_at!) ||
      Date.parse(a.started_at)-Date.parse(b.started_at) || a.id.localeCompare(b.id));
  let gameCount=0;

  for(const game of completed) {
    const rivalry=parents.get(game.rivalry_id)!;
    const a=sidePlayers(rivalry,'a'),b=sidePlayers(rivalry,'b');
    const format=a.length===1&&b.length===1?'solo':a.length===2&&b.length===2?'doubles':'uneven';
    if(format==='solo')for(const p of [...a,...b])states.get(p.id)!.singlesPlayed++;
    if(mode==='solo'&&format!=='solo' || mode==='team'&&format==='solo')continue;
    gameCount++;
    const s=score(game.goals);
    const outcome=s.a===s.b?.5:s.a>s.b?1:0;
    const weight=eloMarginWeight(Math.abs(s.a-s.b),outcome===.5) *
      (format==='solo'?1:format==='doubles'?ELO_RULES.teamWeight:ELO_RULES.unevenWeight);
    const members=[
      ...a.map(p=>({id:p.id,coefficient:1/a.length,actual:outcome})),
      ...b.map(p=>({id:p.id,coefficient:-1/b.length,actual:1-outcome})),
    ];
    const offset=ELO_RULES.handicap*(a.length-b.length)/RATING_SCALE;
    const pregame=offset+members.reduce((sum,m)=>sum+states.get(m.id)!.mean*m.coefficient,0);
    const expected=probability(pregame);
    const variance=members.reduce((sum,m)=>sum+m.coefficient**2/states.get(m.id)!.precision,0);
    // The posterior score z solves z = pregame + weight*variance*(outcome-sigmoid(z)).
    let posteriorScore=pregame;
    for(let i=0;i<30;i++){
      const p=probability(posteriorScore);
      const step=(posteriorScore-pregame-weight*variance*(outcome-p))/
        (1+weight*variance*p*(1-p));
      posteriorScore-=step;
      if(Math.abs(step)<1e-12)break;
    }
    const posteriorP=probability(posteriorScore);
    for(const member of members) {
      const row=states.get(member.id)!;
      const before=row.rating;
      const move=weight*(outcome-posteriorP)*member.coefficient/row.precision;
      row.mean+=move;
      // Increase confidence only for this player; don't update anyone absent.
      row.precision+=weight*posteriorP*(1-posteriorP)*member.coefficient**2;
      row.rating=ELO_RULES.initial+row.mean*RATING_SCALE;
      row.played++;
      if(member.actual===1)row.wins++;
      else if(member.actual===0)row.losses++;
      else row.draws++;
      row.history.push({gameId:game.id,at:game.ended_at!,before,after:row.rating,
        delta:row.rating-before,expected:member.coefficient>0?expected:1-expected});
    }
  }
  const rows=[...states.values()].filter(row=>row.singlesPlayed>0)
    .sort((a,b)=>Number(b.played>0)-Number(a.played>0) ||
      Number(b.rating.toFixed(1))-Number(a.rating.toFixed(1)) ||
      a.player.name.localeCompare(b.player.name)||a.player.id.localeCompare(b.player.id));
  rows.forEach((row,i)=>{row.rank=i>0&&row.rating.toFixed(1)===rows[i-1].rating.toFixed(1)?
    rows[i-1].rank:i+1;});
  // Keep the Gaussian implementation detail out of the public result.
  return {rows:rows.map(({mean: _mean,precision: _precision,...row})=>row),
    gameCount,method:'Sequential Bayesian Bradley–Terry (diagonal Gaussian approximation)'};
}
