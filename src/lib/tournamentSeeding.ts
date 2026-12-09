import type { Entry } from './tournaments';
import { playerDivision } from './divisions';
export type Seeding = 'Elo' | 'Random' | 'Manual';
export function shuffled(entries: Entry[], random: () => number) {
  const result = [...entries];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
/** Andrew leads the field; the remaining players shuffle within their divisions. */
export function seedEntries(entries: Entry[], mode: Seeding, random = Math.random) {
  if (mode === 'Manual') return [...entries];
  if (mode === 'Random') return shuffled(entries, random);
  const ranked = [...entries].sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  if (entries[0]?.members) return ranked;
  const andrew = ranked.find(player => player.name.trim().toLowerCase() === 'andrew');
  const remaining = ranked.filter(player => player !== andrew);
  return [
    ...(andrew ? [andrew] : []),
    ...shuffled(remaining.filter(player => playerDivision(player) === 'd1'), random),
    ...shuffled(remaining.filter(player => playerDivision(player) !== 'd1'), random),
  ];
}
export function eloSeedDescription() {
  return 'Andrew stays #1 when selected. The remaining Division 1 players shuffle next, then everyone else shuffles after them.';
}
