import { useLocation, useSearchParams } from 'react-router-dom';
import { useAvailabilityDate } from '../lib/playerAvailability';
import { SEASON_ONE_DAY, type SeasonFilter } from '../lib/seasons';
import './views/views.css';
import './season-switch.css';

const options = [['all', 'All seasons'], ['1', 'Season 1'], ['0', 'Season 0']] as const;

function useSeason(defaultSeason: 'all' | '1', preview = false) {
  const today = useAvailabilityDate();
  const launched = preview || today >= SEASON_ONE_DAY;
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const value = params.get('season');
  const season: SeasonFilter = launched && (value === '0' || value === '1') ? value : defaultSeason;

  function select(id: SeasonFilter) {
    if (id === season) return;
    const next = new URLSearchParams(params);
    if (id === defaultSeason) next.delete('season');
    else next.set('season', id);
    setParams(next, { replace: true, preventScrollReset: true, state });
  }

  return { today, launched, season, select };
}

export function useSeasonSwitch(preview = false) {
  const { today, launched, season, select } = useSeason('1', preview);
  const seasonSwitch = launched && (
    <nav className="view-tabs season-switch" aria-label="Season">
      {options.slice(1).map(([id, label]) => <button key={id} type="button" aria-pressed={season === id} onClick={() => select(id)}>{label}</button>)}
    </nav>
  );
  return { today, launched, archived: season === '0', seasonSwitch };
}

export function useSeasonMenu(beforeChange?: () => void) {
  const { today, launched, season, select } = useSeason('all');
  const seasonQuery = season === 'all' ? '' : '?season=' + season;
  const seasonMenu = launched && (
    <select className="season-menu" aria-label="Season" value={season} onChange={e => {
      beforeChange?.();
      select(e.target.value as SeasonFilter);
    }}>
      {options.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>
  );
  return { today, season, seasonQuery, seasonMenu };
}

export { useSeasonMenu as useRivalrySeason };
