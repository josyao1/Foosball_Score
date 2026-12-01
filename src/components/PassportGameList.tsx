import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { GoalBall } from './GoalBall';
import { clock, duration } from '../lib/stats';
import { gameDate, gameTime } from '../lib/time';
import type { PlayerPassport } from '../lib/players';

export type PassportGameEntry = PlayerPassport['recent'][number] & {team?: boolean};

export function PassportGameList({entries,showType=false,label='Recent games'}:
  {entries:PassportGameEntry[];showType?:boolean;label?:string}) {
  return <ol className="passport-recent-list" aria-label={label}>{entries.map(result=><li key={result.game.id}>
    <Link to={'/game/' + result.game.id}>
      <span className={'passport-result result-' + result.result}>
        <span className="rc-sr">{result.result==='W'?'Win':result.result==='L'?'Loss':'Draw'}</span>
        <span className="passport-result-ball" aria-hidden="true"><GoalBall size={34}/><b>{result.result}</b></span>
      </span>
      <span className="passport-recent-opponent">
        <strong>vs {result.opponent}</strong>
        {result.teammates.length>0 && <span className="passport-recent-teammate">with <b>{result.teammates.join(' and ')}</b></span>}
        <time dateTime={result.game.started_at}>{gameDate(result.game.started_at)} · {gameTime(result.game.started_at)}</time>
      </span>
      <span className="passport-recent-score">
        <strong>{result.own}–{result.against}</strong>
        <small>{clock(duration(result.game))} played</small>
        {showType && <span className="passport-game-type">{result.team?'Team':'Solo'}</span>}
      </span>
      <ArrowUpRight size={13} aria-hidden="true"/>
    </Link>
  </li>)}</ol>;
}
