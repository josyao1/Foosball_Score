import { ELO_RULES, eloMarginWeight, type eloRatings } from './elo';
import { fitRatings, probability, RATING_SCALE } from './eloFit';
import { sidePlayers } from './participants';
import type { Rivalry, Side } from './types';

/** Same evidence, format weights and handicap as a completed rated game. */
export function projectMatchElo(fit:ReturnType<typeof eloRatings>['fit'],aIds:string[],bIds:string[],aMargin:number,bMargin=aMargin){
 const ids=[...aIds,...bIds],indices=ids.map(id=>fit.roster.findIndex(p=>p.id===id));
 if(!aIds.length||!bIds.length||aIds.length>2||bIds.length>2||new Set(ids).size!==ids.length||indices.some(i=>i<0)||[aMargin,bMargin].some(m=>!Number.isFinite(m)||m<2))return null;
 const members=indices.map((index,i)=>({index,coefficient:i<aIds.length?1/aIds.length:-1/bIds.length}));
 const offset=ELO_RULES.handicap*(aIds.length-bIds.length)/RATING_SCALE;
 const formatWeight=aIds.length===1&&bIds.length===1?1:aIds.length===bIds.length?ELO_RULES.teamWeight:ELO_RULES.unevenWeight;
 const scenario=(outcome:number,margin:number)=>{
  const next=fitRatings([...fit.evidence,{members,offset,outcome,weight:eloMarginWeight(margin)*formatWeight}],fit.values);
  return indices.map(i=>({before:1500+fit.values[i]*RATING_SCALE,after:1500+next[i]*RATING_SCALE,delta:(next[i]-fit.values[i])*RATING_SCALE}));
 };
 return {expected:probability(offset+members.reduce((sum,m)=>sum+fit.values[m.index]*m.coefficient,0)),marginWeight:eloMarginWeight(aMargin),leftWins:scenario(1,aMargin),rightWins:scenario(0,bMargin)};
}

/** Start with a 10–5 result, then 10–8, then a valid overtime finish. */
export function projectLiveElo(fit:ReturnType<typeof eloRatings>['fit'],rivalry:Rivalry,scores:Record<Side,number>){
 const loserScore=(n:number)=>n<=5?5:n<=8?8:n;
 const bLoss=loserScore(scores.b),aLoss=loserScore(scores.a);
 const aFinal={a:Math.max(10,scores.a,bLoss+2),b:bLoss};
 const bFinal={a:aLoss,b:Math.max(10,scores.b,aLoss+2)};
 const preview=projectMatchElo(fit,sidePlayers(rivalry,'a').map(p=>p.id),sidePlayers(rivalry,'b').map(p=>p.id),aFinal.a-aFinal.b,bFinal.b-bFinal.a);
 return preview?{...preview,aFinal,bFinal}:null;
}
/** Append one hypothetical 1v1 to the current all-games evidence and refit.
 * This neither creates a game nor changes the supplied fit. */
export function projectSoloElo(fit:ReturnType<typeof eloRatings>['fit'],leftId:string,rightId:string,margin:number){
 return projectMatchElo(fit,[leftId],[rightId],margin);
}
