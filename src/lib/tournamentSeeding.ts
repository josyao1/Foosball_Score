import type { Entry } from './tournaments';
export type Seeding = 'Elo' | 'Random' | 'Manual';
function shuffled(entries: Entry[], random: () => number) {
  const result = [...entries];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
/** Rank within the selected field, then randomize only inside each Elo band. */
export function seedEntries(entries: Entry[], mode: Seeding, random = Math.random) {
  if (mode === 'Manual') return [...entries];
  if (mode === 'Random') return shuffled(entries, random);
  const ranked = [...entries].sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return [...ranked.slice(0, 1), ...shuffled(ranked.slice(1, 5), random), ...shuffled(ranked.slice(5), random)];
}
export function eloSeedDescription(count: number) {
  if (count < 3) return 'The top Elo player stays #1. With two players, the order is fixed.';
  return `Top Elo stays #1. Elo ranks #2–${Math.min(5, count)} shuffle among themselves${count > 6 ? `; #6–${count} shuffle separately` : count === 6 ? '; #6 stays in place' : ''}.`;
}
