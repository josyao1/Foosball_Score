import { useSearchParams } from 'react-router-dom';
import { useAvailabilityDate } from '../lib/playerAvailability';
import { SEASON_ONE_DAY } from '../lib/seasons';
import './views/views.css';
import './season-switch.css';

export function useSeasonSwitch() {
  const today = useAvailabilityDate();
  const [params, setParams] = useSearchParams();
  const launched = today >= SEASON_ONE_DAY;
  const archived = launched && params.get('season') === '0';

  function select(previous: boolean) {
    if (previous === archived) return;
    const next = new URLSearchParams(params);
    if (previous) next.set('season', '0');
    else next.delete('season');
    setParams(next, { replace: true, preventScrollReset: true });
  }

  const seasonSwitch = launched && (
    <nav className="view-tabs season-switch" aria-label="Season">
      <button type="button" aria-pressed={!archived} onClick={() => select(false)}>Season 1</button>
      <button type="button" aria-pressed={archived} onClick={() => select(true)}>Season 0</button>
    </nav>
  );
  return { today, launched, archived, seasonSwitch };
}
