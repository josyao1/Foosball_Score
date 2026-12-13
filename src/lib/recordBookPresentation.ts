import type {BookCandidate, BookRecord} from './recordBook';

const matchWide = new Set(['longest','highest','leadChanges','dunks','banks','ownGoals','specials','rivalry']);
export function recordHolderGroups(record: BookRecord) {
  const groups = new Map<string, {key:string; entry:BookCandidate; performances:BookCandidate[]}>();
  for (const entry of record.holders) {
    const roster = entry.players.map(p=>p.id).sort().join('|');
    const key = matchWide.has(record.id) ? `${roster}:${entry.label}` : roster || entry.key;
    const group = groups.get(key);
    if (group) group.performances.push(entry);
    else groups.set(key, {key, entry, performances:[entry]});
  }
  return [...groups.values()];
}
export function recordTieSummary(record: BookRecord) {
  const players = new Set(record.holders.flatMap(entry=>entry.players.map(p=>p.id))).size;
  const n = record.holders.length;
  return `${players ? `${players} ${players===1?'player':'players'}${matchWide.has(record.id)?' involved':''} · `:''}${n} ${n===1?'performance':'performances'}`;
}
export const recordUnits: Record<string,string> = {
  pairStreak:'wins together',partners:'partners',upsetStreak:'series',
  highest:'goals combined',comeback:'goals down',matchPoints:'match points saved',leadChanges:'lead changes',
  run:'unanswered goals',rung:'goals from one rung',dunks:'dunks',banks:'banks',ownGoals:'own goals',specials:'special goals',
  playerWins:'wins',playerGoals:'goals',playerGames:'games',opponents:'opponents beaten',streak:'wins in a row',
  weekGames:'games',weekGoals:'goals',dayGames:'games',dayGoals:'goals',rivalry:'meetings',
};
