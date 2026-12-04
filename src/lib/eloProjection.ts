import { eloMarginWeight, type eloRatings } from './elo';
import { fitRatings, probability, RATING_SCALE } from './eloFit';
/** Append one hypothetical 1v1 to the current all-games evidence and refit.
 * This neither creates a game nor changes the supplied fit. */
export function projectSoloElo(fit:ReturnType<typeof eloRatings>['fit'],leftId:string,rightId:string,margin:number){
 const a=fit.roster.findIndex(p=>p.id===leftId),b=fit.roster.findIndex(p=>p.id===rightId);
 if(a<0||b<0||a===b||!Number.isFinite(margin)||margin<2)return null;
 const weight=eloMarginWeight(margin);
 const scenario=(outcome:number)=>{
  const next=fitRatings([...fit.evidence,{members:[{index:a,coefficient:1},{index:b,coefficient:-1}],offset:0,outcome,weight}],fit.values);
  return [a,b].map(i=>({before:1500+fit.values[i]*RATING_SCALE,after:1500+next[i]*RATING_SCALE,delta:(next[i]-fit.values[i])*RATING_SCALE}));
 };
 return {expected:probability(fit.values[a]-fit.values[b]),marginWeight:weight,leftWins:scenario(1),rightWins:scenario(0)};
}
