import { ELO_RULES, eloMarginWeight, type eloRatings } from './elo';
import { fitRatings, probability, RATING_SCALE } from './eloFit';
import { standardEloUpdate, type HybridEloFit } from './hybridElo';
import { sidePlayers } from './participants';
import type { Rivalry, Side } from './types';

/** The projection uses EXACTLY the same settlement function as a finished game. */
export function projectMatchElo(fit:ReturnType<typeof eloRatings>['fit']|HybridEloFit,aIds:string[],bIds:string[],aMargin:number,bMargin=aMargin){
 const ids=[...aIds,...bIds],indices=ids.map(id=>fit.roster.findIndex(p=>p.id===id));
 if(!aIds.length||!bIds.length||aIds.length>2||bIds.length>2||new Set(ids).size!==ids.length||indices.some(i=>i<0)||[aMargin,bMargin].some(m=>!Number.isFinite(m)||m<2))return null;
 if('model' in fit && fit.model==='hybrid') {
  const first=standardEloUpdate(fit.ratings,aIds,bIds,1,aMargin,fit.doublesHistory);
  const second=standardEloUpdate(fit.ratings,aIds,bIds,0,bMargin,fit.doublesHistory);
  if(!first||!second)return null;
  const scenario=(result:typeof first)=>result.changes.map(({before,after,delta})=>({before,after,delta}));
  return {expected:first.expected,marginWeight:first.marginMultiplier,
    leftWins:scenario(first),rightWins:scenario(second)};
 }
 const members=indices.map((index,i)=>({index,coefficient:i<aIds.length?1/aIds.length:-1/bIds.length}));
 const offset=ELO_RULES.handicap*(aIds.length-bIds.length)/RATING_SCALE;
 const formatWeight=aIds.length===1&&bIds.length===1?1:aIds.length===bIds.length?ELO_RULES.teamWeight:ELO_RULES.unevenWeight;
 const scenario=(outcome:number,margin:number)=>{
  const next=fitRatings([...fit.evidence,{members,offset,outcome,weight:eloMarginWeight(margin)*formatWeight}],fit.values);
  return indices.map(i=>{
    const before=fit.ratings[fit.roster[i].id],delta=(next[i]-fit.values[i])*RATING_SCALE;
    return {before,after:before+delta,delta};
  });
 };
 return {expected:probability(offset+members.reduce((sum,m)=>sum+(fit.ratings[fit.roster[m.index].id]-1500)*m.coefficient/RATING_SCALE,0)),marginWeight:eloMarginWeight(aMargin),leftWins:scenario(1,aMargin),rightWins:scenario(0,bMargin)};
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
/** Preview a hypothetical singles game. Hybrid fits use immutable pre-game ratings. */
export function projectSoloElo(fit:ReturnType<typeof eloRatings>['fit'],leftId:string,rightId:string,margin:number){
 return projectMatchElo(fit,[leftId],[rightId],margin);
}
