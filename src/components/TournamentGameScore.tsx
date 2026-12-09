import { Link } from 'react-router-dom';
import { gameScore } from '../lib/stats';
import type { Game } from '../lib/types';

type ScorePlayer = { id: string; name: string } | undefined;

/** A bracket-style score column, ordered by the displayed players rather than game sides. */
export function TournamentGameScore({ game, index, players }: { game: Game; index: number; players: [ScorePlayer, ScorePlayer] }) {
  const score = gameScore(game);
  const values = players.map(player => score[game.tournament!.a === player?.id ? 'a' : 'b']);
  const label = `${game.ended_at ? 'Game' : 'Resume live game'} ${index + 1}, ${players[0]?.name} ${values[0]}, ${players[1]?.name} ${values[1]}`;
  return <Link className={'cup-score' + (game.ended_at ? '' : ' playing')} to={'/game/' + game.id}
    title={label} aria-label={label} style={{gridColumn:index + 2}}>
    {values.map((value, side) => <span key={side} className={value > values[1 - side] ? 'leading' : ''}>{value}</span>)}
  </Link>;
}
