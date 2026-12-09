import type { Entry } from "./tournaments";
import { shuffled } from "./tournamentSeeding";

export type Pairing = "Manual" | "Random" | "Balanced";
export const members = (entry: Entry) => entry.members ?? [entry];
export const sideId = (players: { id: string }[]) =>
  players
    .map((p) => p.id)
    .sort()
    .join("+");

export function team(a: Entry, b: Entry, penalty = 0): Entry {
  return {
    id: sideId([a, b]),
    name: a.name + " & " + b.name,
    rating: a.rating + b.rating,
    penalty,
    members: [a, b],
  };
}
export function pair(pool: Entry[], method: Pairing): Entry[] {
  if (method === "Manual") return [];
  const ordered =
    method === "Random"
      ? shuffled(pool, Math.random)
      : [...pool].sort(
          (a, b) => b.rating - a.rating || a.name.localeCompare(b.name),
        );
  const result: Entry[] = [];
  while (ordered.length >= 2)
    result.push(team(ordered.shift()!, ordered.pop()!));
  return result;
}
