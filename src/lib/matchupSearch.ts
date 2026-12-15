import { sidePlayers } from './participants';
import type { Rivalry } from './types';

// Apply the same team and opponent semantics to games and rivalry tickets.
export function matchupSearch(query: string) {
  const text = query.trim().toLowerCase().replace(/\s+/g, ' ');
  const versus = text.split(/ vs\.? /);
  const teammates = (side: string) => side.split(/\s*&\s*| and /).filter(Boolean);
  const left = teammates(versus[0]);
  const right = teammates(versus[1] ?? '');
  const words = text.split(/[ ,]+/).filter(Boolean);

  // Each name in a pair must refer to a different player.
  function match(names: string[], terms: string[]): boolean {
    if (!terms.length || terms.length > names.length) return false;
    return names.some((name, i) => name.includes(terms[0]) &&
      (terms.length === 1 || match(names.filter((_, j) => j !== i), terms.slice(1))));
  }

  return (rivalry: Rivalry) => {
    if (!text) return true;
    const [a,b] = (['a','b'] as const).map(side =>
      sidePlayers(rivalry,side).map(p => p.name.toLowerCase()));
    if (versus.length > 1) return versus.length === 2 && (
      (match(a,left) && match(b,right)) || (match(b,left) && match(a,right))
    );
    if (left.length > 1) return match(a,left) || match(b,left);
    const all = [...a,...b];
    return all.some(name=>name.includes(text)) || match(all,words);
  };
}
