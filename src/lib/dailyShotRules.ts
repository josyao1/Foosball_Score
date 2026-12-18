export const possessionLimit = 5;

// This day's first table went live before it was replaced. Keep its scores
// and kick logs separate without shifting the rest of the rotation.
export function replacementSeed(day: string) {
  return day === '2026-12-18' ? 11771 : undefined;
}

// Kicks span the whole round. Passes count only within the scoring possession.
export type Finish = { goal: boolean; used: number; kicks: number; own: number; passes: number };
