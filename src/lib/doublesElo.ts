import { probability, RATING_SCALE } from './eloFit';

const HISTORY_LIMIT = 3;
const RATING_WEIGHT = 4;

export function doublesStrength(first:number, second:number) {
  return .7 * Math.min(first,second) + .3 * Math.max(first,second);
}

// One key per exact pairing, independent of jersey side, lineup order or rivalry ID.
// Store each result from the perspective of the canonical first pair.
function pairing(a:string[], b:string[]) {
  const left = [...a].sort(), right = [...b].sort();
  const reversed = left[0] > right[0];
  return {key:JSON.stringify(reversed ? [right,left] : [left,right]), reversed};
}

export class DoublesHistory {
  private readonly results = new Map<string,number[]>();

  predict(ratings:Record<string,number>, a:string[], b:string[]) {
    const {key,reversed} = pairing(a,b);
    const results = this.results.get(key) ?? [];
    const points = results.reduce((sum,r)=>sum+(reversed ? 1-r : r),0);
    const strength = (pair:string[])=>doublesStrength(ratings[pair[0]],ratings[pair[1]]);
    const baseExpected = probability((strength(a)-strength(b))/RATING_SCALE);
    const expected = (RATING_WEIGHT*baseExpected+points)/(RATING_WEIGHT+results.length);
    return {expected,baseExpected,meetings:results.length};
  }

  record(a:string[], b:string[], outcome:number) {
    const {key,reversed} = pairing(a,b);
    const results = this.results.get(key) ?? [];
    results.push(reversed ? 1-outcome : outcome);
    if (results.length > HISTORY_LIMIT) results.shift();
    this.results.set(key,results);
  }
}
