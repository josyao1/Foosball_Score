import { newRun, play, type Run, type Table } from '../../lib/dailyShotPhysics';

export type Session = { run: Run; moves: number[][]; power: number };

// Store only committed kicks for the most recent Pacific day on this device.
// A tab switch, a profile change or a refresh can replay them without a network call.
export function restoreRound(key: string, day: string, base: Table): Session {
  const current: Session = { run: newRun(base), moves: [], power: 70 };
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved?.day === day && Array.isArray(saved.moves)) {
      for (const move of saved.moves) {
        play(current.run, base, move, false);
        current.moves.push(move);
        current.power = move[2];
      }
    }
  } catch {
    /* An interrupted write can still leave a playable prefix. */
  }
  return current;
}
export function storeRound(key: string, day: string, moves: number[][]) {
  try {
    localStorage.setItem(key, JSON.stringify({ day, moves }));
  } catch {
    /* A blocked cache shouldn't prevent play. */
  }
}
