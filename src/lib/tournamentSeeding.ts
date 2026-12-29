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
function soloGroups(entries: Entry[], at: number, promotedId?:string) {
  const first: Entry[] = [], d1: Entry[] = [], d2: Entry[] = [];
  for (const entry of entries) {
    if (entry.name.trim().toLowerCase() === 'andrew') first.push(entry);
    else if (playerDivision({name:entry.name,seasonOnePromoted:entry.id===promotedId}, at) === 'd1') d1.push(entry);
    else d2.push(entry);
  }
  return [first, d1, d2];
}

/** Correct a saved solo draw without rerolling the order within each group. */
export function alignSoloSeeds(entries: Entry[], at: number, promotedId?:string) {
  return soloGroups(entries, at, promotedId).flat();
}

/** Andrew leads the field; shuffle within the divisions in effect at kickoff. */
export function seedEntries(entries: Entry[], mode: Seeding, random = Math.random, at = Date.now(), promotedId?:string) {
  if (mode === 'Manual') return [...entries];
  if (mode === 'Random') return shuffled(entries, random);
  const ranked = [...entries].sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  if (entries[0]?.members) return ranked;
  const [first, d1, d2] = soloGroups(ranked, at, promotedId);
  return [...first, ...shuffled(d1, random), ...shuffled(d2, random)];
}
export function eloSeedDescription() {
  return 'Andrew first if selected. Shuffle the rest of D1, then everyone else.';
}
