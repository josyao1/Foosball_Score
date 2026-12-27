import { useEffect, useState } from 'react';
import type { Root } from 'react-dom/client';
import { ArrowRight } from 'lucide-react';
import { GoalBall } from './GoalBall';
import './league-access.css';

// A courtesy screen for casual visitors. This does not authorize API requests.
const key = 'tabletalk.league-access.v1';

function remembered() {
  try { return localStorage.getItem(key) === 'yes'; }
  catch { return false; }
}

export function withLeagueAccess(root: Root, enter: () => void) {
  if (remembered()) enter();
  else root.render(<LeaguePrompt enter={enter}/>);
}

function LeaguePrompt({ enter }: { enter: () => void }) {
  const [error, setError] = useState(false);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === key && remembered()) enter();
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [enter]);

  return <main className="league-access">
    <form onSubmit={event => {
      event.preventDefault();
      const field = event.currentTarget.elements.namedItem('password') as HTMLInputElement;
      if (field.value.trim().toLowerCase() !== 'dunk') {
        setError(true);
        field.focus();
        field.select();
        return;
      }
      try { localStorage.setItem(key, 'yes'); }
      catch { /* With storage blocked, allow this visit. */ }
      enter();
    }}>
      <h1><img src="/ixl-league.svg" width="38" height="38" alt=""/>table<span>talk.</span></h1>
      <label id="league-clue" htmlFor="league-password">The password is <GoalBall flags={['dunk']} size={32}/></label>
      <p id="league-shot-hint">Andrew abuses people with this shot type.</p>
      <input id="league-password" name="password" type="password" autoComplete="current-password"
        autoCapitalize="none" required aria-label="League password" aria-invalid={error} aria-describedby="league-clue league-shot-hint league-hint"
        onChange={() => setError(false)}/>
      <button type="submit">Enter <ArrowRight size={18} aria-hidden="true"/></button>
      <p id="league-hint" aria-live="polite">{error ? 'Incorrect password. Try again.' : 'We’ll remember this browser.'}</p>
    </form>
  </main>;
}
