import { useMemo, type CSSProperties } from 'react';
import { Crown, Star, Timer, Trophy } from 'lucide-react';
import { milestoneText } from '../lib/goalMilestones';
import { useGameMilestones } from './GameAchievements';
import { clock, duration, gameScore, winner } from '../lib/stats';
import { sidePlayers } from '../lib/participants';
import { otherSide, playerName, type Game, type Rivalry, type Side } from '../lib/types';
import { usePlayerAppearance } from '../lib/PlayerAppearanceContext';
import { tournamentResult } from '../lib/tournamentRecords';
import { roundLabel, type Tournament } from '../lib/tournaments';
import { gameHighlights } from '../lib/records';
import { PlayerJersey } from './PlayerJersey';
import { TicketAchievements } from './TicketAchievements';
import { MatchTicketActions } from './MatchTicketActions';
import './game-result.css';

function ResultSide({rivalry,side,score,won,seed}:{rivalry:Rivalry;side:Side;score:number;won:boolean;seed?:number}) {
  const players = sidePlayers(rivalry,side);
  const first = usePlayerAppearance(players[0]?.name ?? '');
  const second = usePlayerAppearance(players[1]?.name ?? players[0]?.name ?? '');
  return <div className="result-table-side" data-won={won||undefined}
    style={{'--kit':first.color,'--partner':second.color} as CSSProperties}>
    <div className="result-team">
      <div className="result-jerseys">{players.map(person => <PlayerJersey key={person.id} name={person.name} decorative/>)}</div>
      <strong>{seed&&<small>#{seed} </small>}{playerName(rivalry,side)}</strong>
    </div>
    <b className={`result-digit${won?' is-winner':''}`}>{score}</b>
  </div>;
}

function highlight(game:Game,win:Side) {
  if (gameScore(game)[otherSide(win)]===0) return 'Shutout';
  const {largestDeficit,leadChanges} = gameHighlights(game);
  if (largestDeficit[win]>=3) return `${largestDeficit[win]}-goal comeback`;
  if (leadChanges>=3) return `${leadChanges} lead changes`;
}

export function GameResult({game,rivalry,animate,tournament,games}:{
  game:Game; rivalry:Rivalry; animate:boolean; tournament?:Tournament; games?:Game[];
}) {
  const milestones = useGameMilestones(game.id);
  const scores = gameScore(game), win = winner(game);
  const cup = useMemo(()=>tournament && games ? tournamentResult(tournament,games,game) : undefined,[tournament,games,game]);
  const distinction = cup?.title ? (cup.upset?'Title upset':'Tournament champion') : cup?.upset ? 'Series upset'
    : cup?.clinched ? 'Series win' : !game.tournament && win ? highlight(game,win) : undefined;
  const details = cup && [
    cup.name, roundLabel(cup.round), cup.series && `Series ${cup.series}`
  ].filter(Boolean).join(' · ');
  const Emblem = cup?.title ? Crown : Trophy;
  return <section className="game-result-panel" aria-label="Game result">
    <article className="result-design result-table" data-honor={cup?.title||cup?.upset||milestones.length>0?true:undefined}
      aria-label={`Final score: ${rivalry.player_a} ${scores.a}; ${rivalry.player_b} ${scores.b}`}>
      <header className="result-meta">
        <span className="result-final">Final <span className="result-duration"><Timer size={14} aria-hidden="true"/>{clock(duration(game))}</span></span>
        <MatchTicketActions game={game} rivalry={rivalry} mode="stamp"/>
      </header>
      <div className="result-table-field">
        <div className="result-center-circle" aria-hidden="true">{win&&<Emblem/>}</div>
        {(['a','b'] as const).map(side=><ResultSide key={side} rivalry={rivalry} side={side} score={scores[side]} won={win===side} seed={cup?.seeds?.[side]}/>)}
        <span className="result-table-net result-table-net-left" aria-hidden="true"/><span className="result-table-net result-table-net-right" aria-hidden="true"/>
      </div>
      <div className="result-verdict">
        {distinction&&<span className="result-distinction">{distinction}</span>}
        <strong className="result-outcome">{win ? `${playerName(rivalry, win)} wins.` : 'Draw.'}</strong>
        {details&&<span className="result-cup">{details}</span>}
      </div>
      {milestones.length>0 && <ul className="result-milestones" aria-label="Game milestones">{milestones.map(m=><li key={`${'kind' in m ? m.kind : m.playerId}-${m.total}`}><Star size={14} aria-hidden="true"/><span>{milestoneText(m)}</span></li>)}</ul>}
      <TicketAchievements gameId={game.id} animate={animate}/>
    </article>
  </section>;
}
