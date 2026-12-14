import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { GoalBall } from './GoalBall';
import { clock, duration } from '../lib/stats';
import { dateFormatter, gameDate, gameTime, shortTime } from '../lib/time';
import type { PlayerPassport } from '../lib/players';

const monthDay = dateFormatter({month:'short',day:'numeric'});
const year = dateFormatter({year:'numeric'});

function GameTime({start}:{start:string}) {
  const full = `${gameDate(start)} · ${gameTime(start)}`;
  const date = year(start)===year(Date.now()) ? monthDay(start) : gameDate(start);
  return <time dateTime={start} title={full} aria-label={full}>{date} · {shortTime(start)}</time>;
}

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
        <span className="passport-recent-meta">
          {result.teammates.length>0 && <span className="passport-recent-teammate">with <b>{result.teammates.join(' and ')}</b> · </span>}
          <GameTime start={result.game.started_at}/>
        </span>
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
