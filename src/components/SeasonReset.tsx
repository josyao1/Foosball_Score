import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, Hourglass } from 'lucide-react';
import { andrewPromotionCredits, divisionStandings } from '../lib/divisionRecords';
import { playerDivision, promotionTarget } from '../lib/divisions';
import { eloDelta, eloNumber, qualifiedStandings, type EloMode } from '../lib/elo';
import { playerAppearance } from '../lib/playerAppearance';
import { selectedPlayer, openProfilePicker } from '../lib/profile';
import { SEASON_ONE_START, WRAPPED_HOME_DAYS, seasonOneElo, seasonDaysLeft, seasonOpenings, type SeasonRating } from '../lib/seasons';
import { useStore } from '../lib/store';
import { dateFormatter, gameDate } from '../lib/time';
import { useElo } from '../lib/useElo';
import { DemotionRule } from './DivisionPromotion';
import { Dialog } from './Dialog';
import { PlayerJersey } from './PlayerJersey';
import './season-reset.css';

const resetDate = dateFormatter({ month: 'short', day: 'numeric' })(SEASON_ONE_START);
const boards: [EloMode, string][] = [
  ['solo', 'Solo'],
  ['team', 'Team'],
  ['all', 'All games'],
];

function useProjection(mode: EloMode) {
  const { fit, rows, allRows } = useElo(mode);
  const ratings = useMemo(() => seasonOpenings(allRows), [allRows]);
  return { ratings, rows, roster: fit.roster };
}

function RatingCells({ closing, opening }: SeasonRating) {
  const delta = Number(eloNumber(opening)) - Number(eloNumber(closing));
  return (
    <>
      <td>{eloNumber(closing)}</td>
      <td className={delta < 0 ? 'cut' : delta > 0 ? 'gain' : ''}>{delta ? eloDelta(delta) : '—'}</td>
      <td>
        <strong>{eloNumber(opening)}</strong>
      </td>
    </>
  );
}

function TableHeading({ label }: { label: string }) {
  return (
    <thead>
      <tr>
        <th scope="col">{label}</th>
        <th scope="col">Now</th>
        <th scope="col">Change</th>
        <th scope="col">Season 1</th>
      </tr>
    </thead>
  );
}

function LeaguePreview({
  profile,
  initialMode,
  back,
  close,
}: {
  profile: string | null;
  initialMode: EloMode;
  back: () => void;
  close: () => void;
}) {
  const [mode, setMode] = useState(initialMode);
  const { rows, ratings } = useProjection(mode);
  const eligible = qualifiedStandings(rows)
    .filter((row) => row.rank !== null)
    .map(({player}) => ({player, ...ratings.get(player.id)!}))
    .sort((a,b) => b.opening - a.opening || a.player.name.localeCompare(b.player.name) || a.player.id.localeCompare(b.player.id));
  const selected = selectedPlayer(
    eligible.map((r) => r.player),
    profile,
  );
  function playerRow({ player, closing, opening }: (typeof eligible)[number], rank: number) {
    return (
      <tr key={player.id} className={player.id === selected?.id ? 'is-selected' : undefined}>
        <th scope="row">
          <span>
            <small>{rank}</small>
            <PlayerJersey name={player.name} appearance={playerAppearance(player)} decorative />
            {player.name}
          </span>
        </th>
        <RatingCells closing={closing} opening={opening} />
      </tr>
    );
  }
  // Match the shared ranks on the opening leaderboard.
  let rank = 0;
  return (
    <Dialog title="Season 1 Elo" className="season-dialog season-league" closeOnBackdrop onClose={close}>
      <div className="season-actions">
        <button onClick={back}>
          <ArrowLeft size={15} /> Reset details
        </button>
        <div role="group" aria-label="Preview board" className="elo-modes">
          {boards.map(([id, label]) => (
            <button key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {eligible.length ? (
        <div className="season-table-scroll">
          <table aria-label="Projected league standings">
            <TableHeading label="Player" />
            <tbody>
              {eligible.map((row, index) => {
                if (!index || eligible[index - 1].opening !== row.opening) rank = index + 1;
                return playerRow(row, rank);
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No ranked players on this board yet.</p>
      )}
    </Dialog>
  );
}

function Promotion({ id }: { id: string }) {
  const { games, rivalries, players } = useStore();
  const record = useMemo(
    () => divisionStandings(games, rivalries, players).d2.find((r) => r.player.id === id),
    [games, rivalries, players, id],
  );
  if (!record) return <p>Play 10 singles games to qualify for a division.</p>;
  return (
    <div className="season-credit">
      <span>Your D2 promotion credits</span>
      <b>{record.promotionProgress}/{promotionTarget(SEASON_ONE_START - 1)} <ArrowRight size={14} aria-label="becomes" /> 0/{promotionTarget(SEASON_ONE_START)}</b>
    </div>
  );
}

function SeasonDetails({
  profile,
  preview,
  close,
}: {
  profile: string | null;
  preview: () => void;
  close: () => void;
}) {
  const solo = useProjection('solo');
  const team = useProjection('team');
  const all = useProjection('all');
  const projections = { solo, team, all };
  const player = selectedPlayer(solo.roster, profile);
  const d2 = player && playerDivision(player, SEASON_ONE_START) === 'd2';
  return (
    <Dialog title="Season 1 reset" className="season-dialog" closeOnBackdrop onClose={close}>
      <p>{gameDate(SEASON_ONE_START)} · Midnight Pacific</p>
      {player ? (
        <section className="season-estimate">
          <header>
            <PlayerJersey name={player.name} appearance={playerAppearance(player)} decorative />
            <strong>{player.name}</strong>
            <span>If the season ended today</span>
          </header>
          <table aria-label="Projected starting Elo">
            <TableHeading label="Board" />
            <tbody>
              {boards.map(([mode, label]) => {
                const result = projections[mode].ratings.get(player.id);
                return (
                  <tr key={mode}>
                    <th scope="row">{label}</th>
                    {result ? <RatingCells {...result} /> : <td colSpan={3}>No games yet</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ) : (
        <button
          className="season-pick"
          onClick={() => {
            close();
            openProfilePicker();
          }}
        >
          Pick a profile to see your starting Elo <ChevronRight size={16} />
        </button>
      )}
      <button className="season-preview" onClick={preview}>
        Preview league Elo <ArrowRight size={16} />
      </button>
      <h3>Starting Elo on each board</h3>
      <dl className="season-rates">
        <div><dt>Andrew</dt><dd>{seasonOneElo.andrew.toLocaleString('en-US')}</dd></div>
        <div><dt>Other D1</dt><dd>{seasonOneElo.d1.toLocaleString('en-US')}</dd></div>
        <div><dt>Division 2</dt><dd>{seasonOneElo.d2.toLocaleString('en-US')}</dd></div>
      </dl>
      <p>Solo, Team and All games reset to these ratings, even if your Elo is lower today.</p>
      <h3>Divisions start at 0–0</h3>
      <p><strong>{solo.roster.find(p=>p.seasonOnePromoted)?.name ?? 'The Aiden–Frank playoff winner'} joins Division 1.</strong> Records and win rates reset within and across divisions.</p>
      <p>D2 starts at <strong>0/{promotionTarget(SEASON_ONE_START)}</strong> promotion credits. Only new wins over D1 count. Each opponent counts once, and Andrew is worth {andrewPromotionCredits(SEASON_ONE_START)} credits.</p>
      {d2 && <Promotion id={player.id} />}
      <p><DemotionRule/></p>
      <footer>
        <p>Your career record stays intact. Switch to <strong>Season 0</strong> on Elo or Divisions for final standings.</p>
        <p><strong>Season 0 Wrapped</strong> opens {resetDate} on Home for {WRAPPED_HOME_DAYS} days and stays in My profile.</p>
      </footer>
    </Dialog>
  );
}

export function SeasonReset({ profile, mode, today }: { profile: string | null; mode: EloMode; today: string }) {
  const days = seasonDaysLeft(today);
  const [panel, setPanel] = useState<'details' | 'league' | null>(null);
  const close = () => setPanel(null);
  if (!days) return null;
  return (
    <>
      <button type="button" className="season-strip" aria-haspopup="dialog" onClick={() => setPanel('details')}>
        <Hourglass size={18} aria-hidden="true" />
        <strong>
          {days} {days === 1 ? 'day' : 'days'} to <span>season </span>reset
        </strong>
        <span>{resetDate}</span>
        <b>
          Learn more <ChevronRight size={16} aria-hidden="true" />
        </b>
      </button>
      {panel === 'details' && <SeasonDetails profile={profile} close={close} preview={() => setPanel('league')} />}
      {panel === 'league' && (
        <LeaguePreview profile={profile} initialMode={mode} back={() => setPanel('details')} close={close} />
      )}
    </>
  );
}
