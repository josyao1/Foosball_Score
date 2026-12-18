import type { EloGame } from './elo';
import { ELO_CALIBRATION } from './eloCalibration';
import { eligible } from './tournaments';

export type Schedule = { rank:number; average:number; games:number };
const MIN_SCHEDULE_SINGLES = 10;

// Use the singles impact ledger so missing games stay out even if their
// ratings contributed to the immutable calibration.
export function scheduleStrength(impacts:Iterable<EloGame>) {
  const totals = new Map<string,{sum:number;games:number}>();
  const baseline = ELO_CALIBRATION.modes.solo.rows;
  for (const {game,changes,method} of impacts) {
    if (changes.length!==2 || !game.ended_at || game.deleted_at || !eligible(game)) continue;
    for (const [player,opponent] of [[changes[0],changes[1]],[changes[1],changes[0]]]) {
      const rating = method==='legacy' ? baseline[opponent.player.id]?.rating : opponent.before;
      if (rating===undefined) continue;
      const total = totals.get(player.player.id) ?? {sum:0,games:0};
      total.sum += rating;
      total.games++;
      totals.set(player.player.id,total);
    }
  }
  const ordered = [...totals]
    .filter(([,total])=>total.games>=MIN_SCHEDULE_SINGLES)
    .map(([id,{sum,games}])=>({id,games,average:sum/games}))
    .sort((a,b)=>b.average-a.average);
  const result = new Map<string,Schedule>();
  let rank = 0;
  ordered.forEach(({id,games,average},i)=>{
    if (!i || Math.abs(average-ordered[i-1].average)>1e-9) rank=i+1;
    result.set(id,{rank,games,average});
  });
  return result;
}

export const scheduleRank = (s?:Schedule)=>s ? `#${s.rank}` : '—';
export const opponentElo = (s?:Schedule)=>s ? String(Math.round(s.average)) : '—';
