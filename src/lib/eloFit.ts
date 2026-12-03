/** Penalized Bradley–Terry fit in log-odds units. Positive Gaussian prior makes
 * the loss strictly convex even for undefeated players/disconnected schedules.
 * Every solve uses only the supplied prefix; future games never leak into deltas.
 */
export interface RatingEvidence { members: {index:number; coefficient:number}[]; outcome:number; weight:number; offset:number }
export const RATING_SCALE = 400 / Math.log(10);
const PRECISION = (RATING_SCALE / 200) ** 2;
export const probability = (x:number) => x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x));
const log1pexp = (x:number) => Math.max(0,x) + Math.log1p(Math.exp(-Math.abs(x)));
function objective(values:number[],games:RatingEvidence[]) {
  let total = PRECISION * values.reduce((sum,x)=>sum+x*x,0) / 2;
  for(const game of games){const z=game.offset+game.members.reduce((sum,p)=>sum+values[p.index]*p.coefficient,0);total+=game.weight*(log1pexp(z)-game.outcome*z);}
  return total;
}
function solve(matrix:number[][],rhs:number[]) {
  // Cholesky factorization: the positive prior guarantees positive definiteness.
  const n=rhs.length,L=Array.from({length:n},()=>Array(n).fill(0) as number[]);
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
    let v=matrix[i][j];for(let k=0;k<j;k++)v-=L[i][k]*L[j][k];
    L[i][j]=i===j?Math.sqrt(v):v/L[j][j];
  }
  const y=Array(n).fill(0) as number[],x=Array(n).fill(0) as number[];
  for(let i=0;i<n;i++){let v=rhs[i];for(let j=0;j<i;j++)v-=L[i][j]*y[j];y[i]=v/L[i][i];}
  for(let i=n-1;i>=0;i--){let v=y[i];for(let j=i+1;j<n;j++)v-=L[j][i]*x[j];x[i]=v/L[i][i];}
  return x;
}
export function fitRatings(games:RatingEvidence[],initial:number[]) {
  let values=[...initial];
  for(let iteration=0;iteration<30;iteration++){
    const gradient=values.map(x=>PRECISION*x);
    const hessian=values.map((_,i)=>values.map((__,j)=>i===j?PRECISION:0));
    for(const game of games){
      const p=probability(game.offset+game.members.reduce((sum,m)=>sum+values[m.index]*m.coefficient,0));
      const error=game.weight*(p-game.outcome),curvature=game.weight*p*(1-p);
      for(const a of game.members){gradient[a.index]+=error*a.coefficient;for(const b of game.members)hessian[a.index][b.index]+=curvature*a.coefficient*b.coefficient;}
    }
    if(gradient.every(x=>Math.abs(x)<1e-9))break;
    const step=solve(hessian,gradient),loss=objective(values,games);
    let fraction=1,next=values.map((x,i)=>x-step[i]);
    while(objective(next,games)>loss+1e-12 && fraction>1/1024){fraction/=2;next=values.map((x,i)=>x-fraction*step[i]);}
    values=next;
  }
  return values;
}
