import { SEASON_ONE_START } from '../lib/seasons';

export const wrappedBacklog='/backlog?tab=wrapped';
const reviewKey='tabletalk.wrapped.season0.review';

// Keep an early preview in the tab that visited Backlog. A copied Wrapped URL
// should still show the launch date. This is navigation state, not authentication.
export function beginReview(){
  try { sessionStorage.setItem(reviewKey,'1'); } catch { /* storage disabled */ }
}
export function reviewingFromBacklog(params:URLSearchParams){
  if(params.get('from')!=='backlog'||Date.now()>=SEASON_ONE_START)return false;
  try {return sessionStorage.getItem(reviewKey)==='1';} catch {return false;}
}
