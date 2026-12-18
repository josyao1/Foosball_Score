export const possessionLimit = 5;

// Kicks span the whole round. Passes count only within the scoring possession.
export type Finish = { goal: boolean; used: number; kicks: number; own: number; passes: number };
