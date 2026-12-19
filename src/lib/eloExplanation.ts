import { ELO_RULES, type EloGame } from './elo';
import { doublesStrength } from './doublesElo';
import { sidePlayers } from './participants';
import { score } from './stats';
import { otherSide } from './types';
/** Describe inputs from the exact historical fit, never allocate a fictional
 * additive points bonus to inputs of the joint nonlinear model. */
export function eloExplanation(impact:EloGame,playerId:string){
 const change=impact.changes.find(c=>c.player.id===playerId);
 if(!change)return null;
 const own=sidePlayers(impact.rivalry,change.side),opponents=sidePlayers(impact.rivalry,otherSide(change.side));
 const s=score(impact.game.goals),margin=Math.abs(s.a-s.b),draw=s.a===s.b;
 const format=own.length===1&&opponents.length===1?'1v1':own.length===2&&opponents.length===2?'2v2':`${own.length}v${opponents.length}`;
 const formatWeight=format==='1v1'?1:format==='2v2'?ELO_RULES.teamWeight:ELO_RULES.unevenWeight;
 const opposition=impact.changes.filter(c=>c.side!==change.side);
 const doubles=impact.doubles;
 const opponentRating=doubles ? doublesStrength(opposition[0].before,opposition[1].before)
  : opposition.reduce((sum,c)=>sum+c.before,0)/opposition.length;
 return {change,format,opponents,ownScore:s[change.side],opponentScore:s[otherSide(change.side)],
  outcome:draw?'Draw':s[change.side]>s[otherSide(change.side)]?'Win':'Loss',margin,
  expected:change.expected,opponentRating,
  doubles:doubles&&{meetings:doubles.meetings,baseExpected:change.side==='a'?doubles.baseExpected:1-doubles.baseExpected},
  marginWeight:impact.marginMultiplier,formatWeight,evidenceWeight:impact.marginMultiplier*formatWeight,
  extraPlayerAdjustment:own.length!==opponents.length?ELO_RULES.handicap:0};
}
