import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, Hourglass } from 'lucide-react';
import { divisionStandings, DIVISION_PROMOTION_TARGET } from '../lib/divisionRecords';
import { playerDivision } from '../lib/divisions';
import { eloDelta, eloNumber, qualifiedStandings, type EloMode } from '../lib/elo';
import { useAvailabilityDate } from '../lib/playerAvailability';
import { playerAppearance } from '../lib/playerAppearance';
import { selectedPlayer, openProfilePicker } from '../lib/profile';
import { SEASON_ONE_START, seasonBands, seasonDaysLeft, seasonOpenings, type SeasonRating } from '../lib/seasons';
import { useStore } from '../lib/store';
import { dateFormatter, gameDate } from '../lib/time';
import { useElo } from '../lib/useElo';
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
      <td className={delta < 0 ? 'cut' : ''}>{delta < 0 ? eloDelta(delta) : '—'}</td>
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
  const eligible = qualifiedStandings(rows).filter((row) => row.rank !== null);
  const selected = selectedPlayer(
    eligible.map((r) => r.player),
    profile,
  );
  function playerRow({ player }: (typeof rows)[number], rank: number) {
    return (
      <tr key={player.id} className={player.id === selected?.id ? 'is-selected' : undefined}>
        <th scope="row">
          <span>
            <small>{rank}</small>
            <PlayerJersey name={player.name} appearance={playerAppearance(player)} decorative />
            {player.name}
          </span>
        </th>
        <RatingCells {...ratings.get(player.id)!} />
      </tr>
    );
  }
  // The curve preserves ordering. A shared displayed rating is a shared rank.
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
                if (
                  !index ||
                  eloNumber(ratings.get(eligible[index - 1].player.id)!.opening) !==
                    eloNumber(ratings.get(row.player.id)!.opening)
                )
                  rank = index + 1;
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
  const reset = record.promotionReset;
  if (!reset) return <p>No D1 wins to expire.</p>;
  const { match, before, after, repeat, andrew } = reset;
  return (
    <>
      <div className="season-credit">
        <PlayerJersey name={match.opponent.name} appearance={playerAppearance(match.opponent)} decorative />
        <span>
          vs <strong>{match.opponent.name}</strong> · {match.playerScore}–{match.opponentScore}
          <small>{gameDate(match.game.ended_at!)}</small>
        </span>
        <b>
          {before}/{DIVISION_PROMOTION_TARGET} <ArrowRight size={14} aria-label="becomes" /> {after}/
          {DIVISION_PROMOTION_TARGET}
        </b>
      </div>
      <p>
        {andrew
          ? 'Andrew drops from three credits to two. Beat him again next season to restore the third.'
          : repeat
            ? 'Your oldest win expires, but another win against the same player keeps the credit.'
            : before === after
              ? 'Your oldest win expires. Your other wins still cover all four credits.'
              : 'Your oldest win expires. Beat this player again to earn the credit back.'}
      </p>
    </>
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
  const d2 = player && playerDivision(player) === 'd2';
  const { floor, middle, upper, d1, d2: lower } = seasonBands;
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
      <h3>How Elo changes</h3>
      <p>Each rate applies only to points in that range.</p>
      <dl className="season-rates">
        <dt>
          {floor.toLocaleString('en-US')}–{middle.toLocaleString('en-US')}
        </dt>
        <dd>D1 {d1[0]}%</dd>
        <dd>D2 {lower[0]}%</dd>
        <dt>
          {middle.toLocaleString('en-US')}–{upper.toLocaleString('en-US')}
        </dt>
        <dd>D1 {d1[1]}%</dd>
        <dd>D2 {lower[1]}%</dd>
        <dt>Above {upper.toLocaleString('en-US')}</dt>
        <dd>D1 {d1[2]}%</dd>
        <dd>D2 {lower[2]}%</dd>
      </dl>
      <h3>D2 promotion</h3>
      {d2 ? (
        <Promotion id={player.id} />
      ) : (
        <p>Each D2 player’s oldest D1 win expires for promotion. A repeat win can cover it.</p>
      )}
      <footer>All results and career stats stay. Your profile keeps your final Season 0 Elo.</footer>
    </Dialog>
  );
}

export function SeasonReset({ profile, mode }: { profile: string | null; mode: EloMode }) {
  const days = seasonDaysLeft(useAvailabilityDate());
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
