import { MatchClock } from '../components/MatchClock';
import { BackLink } from '../components/PageHistory';
import { useSpectatorCount } from '../lib/useSpectatorCount';
import {GameCommentsProvider} from '../lib/useGameComments';
import {WatchCommentsLayout} from '../components/GameComments';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CircleDot, Radio, Timer, Flame } from 'lucide-react';
import { LiveCrownStakes } from '../components/LiveCrownStakes';
import { LiveEloStakes } from '../components/LiveEloStakes';
import { PlayerJersey } from '../components/PlayerJersey';
import { GoalBall, GOAL_LABELS, goalKind } from '../components/GoalBall';
import { Timeline } from '../components/GameReport';
import { TABLE_RODS, spectatorShot } from '../lib/spectatorShot';
import { sidePlayers } from '../lib/participants';
import { clock, creditedSide, matchPointSide, orderedGoals, gameScore } from '../lib/stats';
import { kitOrder } from '../lib/gameStart';
import { playerName } from '../lib/types';
import type { Goal, Side } from '../lib/types';
import { useStore } from '../lib/store';
import './live-watch.css';

type Burst = {goal:Goal;side:Side};

export function LiveWatch() {
  const {id} = useParams();
  const store=useStore(),{rivalries,players=[]}=store,games=store.allGames??store.games;
  const [burst,setBurst] = useState<Burst|null>(null);
  const seen=useRef<{gameId:string;goalIds:Set<string>}|null>(null);
  const game=games.find(g=>g.id===id && !g.deleted_at);
  const rivalry=rivalries.find(r=>r.id===game?.rivalry_id && !r.deleted_at);
  useSpectatorCount(game && rivalry && !game.ended_at ? game.id : undefined, 'spectator');
  const goals=useMemo(()=>orderedGoals(game?.goals??[]),[game?.goals]);
  const goalIds=goals.map(g=>g.id).join('|');
  useEffect(()=>{
    if(!game)return;
    const known=seen.current?.gameId===game.id ? seen.current.goalIds : null;
    const latestNew=known && !game.ended_at ? [...goals].reverse().find(goal=>!known.has(goal.id)) : undefined;
    if(latestNew)setBurst({goal:latestNew,side:creditedSide(latestNew)});
    else if(!known)setBurst(null);
    seen.current={gameId:game.id,goalIds:new Set(goals.map(goal=>goal.id))};
  },[game?.id,game?.ended_at,goalIds]);
  useEffect(()=>{
    if(!burst)return;
    const timeout=window.setTimeout(()=>setBurst(null),3600);
    return ()=>window.clearTimeout(timeout);
  },[burst]);

  if(!game || !rivalry) return <div className="empty-state"><h1>Game not found</h1><Link className="button secondary" to="/">Back to home</Link></div>;

  const scores=gameScore(game),point=matchPointSide(scores);
  const sides = kitOrder(game), [black,white] = sides;
  const color = (side: Side) => side === black ? 'a' : 'b';
  const shot=burst?spectatorShot({...burst.goal,actor_side:color(burst.goal.actor_side)}):null;
  const ended=Boolean(game.ended_at);
  const tournamentName=game.tournament && game.tournament.id===store.playoff?.id ? store.playoff?.name+" · Game "+game.tournament.number : game.tournament
    ? store.tournaments?.find(t=>t.id===game.tournament?.id && !t.deleted_at)?.name.trim()
    : undefined;
  const heading=ended?'Final scoreboard':tournamentName || 'Live scoreboard';


  return <GameCommentsProvider key={game.id} game={game} rivalry={rivalry} players={players}><div className="live-watch-page">
    <div className="watch-topline">
      <BackLink className="rivalry-directory-back" to="/">Home</BackLink>
    </div>
    <WatchCommentsLayout arena={<section className="watch-arena" aria-label="Spectator scoreboard">
      <header className="watch-arena-header">
        <h1 className={!ended && tournamentName ? "watch-tournament-name" : undefined}>{heading}</h1>
        <span className={'watch-broadcast-status'+(ended?' is-final':'')}><Radio size={14} aria-hidden="true"/>{ended?'Final':game.paused_at?'Paused':'Live'}</span>
      </header>
      {!ended&&!game.tournament?.start.a&&!game.tournament?.start.b&&
        <LiveCrownStakes games={games} rivalries={rivalries} rivalry={rivalry} scores={scores}/>}
      <div className={'watch-table-plan'+(shot?' watch-table-is-playing watch-table-'+shot.kind+' watch-point-'+shot.credited:'')} aria-label={shot?shot.rod.rung+' rung '+GOAL_LABELS[shot.kind]+' animation':'Foosball table illustration'} role="img">
        <span className="watch-table-goal watch-table-goal-a"/>
        <span className="watch-table-goal watch-table-goal-b"/>
        <span className="watch-table-midline"/>
        <span className="watch-table-center-ring"/>
        {TABLE_RODS.map((rod,index)=><span key={index}
          className={'watch-table-rod watch-table-rod-'+index+(shot?.rod===rod?' is-lit':'')}
          style={{left:rod.x+'%'}} data-rung={rod.rung} data-side={rod.side}>
          {Array.from({length:rod.count},(_,i)=><i key={i}/>)}
          {shot?.rod===rod&&<small className="watch-rung-tag">{rod.rung}</small>}
        </span>)}
        {shot ? <svg key={burst!.goal.id} className={'watch-shot-overlay watch-shot-'+shot.kind} viewBox="0 0 1000 160" preserveAspectRatio="none" aria-hidden="true">
          {shot.incomingPath && <path d={shot.incomingPath} pathLength="1" className="watch-shot-incoming"/>}
          <path d={shot.returnPath??shot.path} pathLength="1" className="watch-shot-trail"/>
          {shot.incomingPath && <circle cx={shot.rod.x*10} cy="80" r="19" className="watch-shot-impact"/>}
          <circle r="12" className="watch-shot-ball">
            {shot.impactFraction!==null
              ? <animateMotion path={shot.path} dur="1.15s" calcMode="linear" keyTimes="0;0.58;1" keyPoints={`0;${shot.impactFraction};1`} fill="freeze"/>
              : <animateMotion path={shot.path} dur="1.15s" calcMode="linear" fill="freeze"/>}
          </circle>
        </svg> : <span className="watch-table-ball"/>}
        {shot && <span className={'watch-shot-caption watch-shot-caption-'+shot.kind}>{shot.rod.rung} · {GOAL_LABELS[shot.kind]}</span>}
      </div>
      <div className="watch-scoreboard" role="group" aria-label={'Score: '+playerName(rivalry,black)+' '+scores[black]+', '+playerName(rivalry,white)+' '+scores[white]}>
        {sides.map(side=><div className={'watch-team watch-team-'+color(side)+(burst?.side===side?' is-scoring':'')+(point===side&&!ended?' is-match-point':'')} key={side}>
          <div className="watch-team-identity">
            <span className={'watch-kit-badge watch-kit-'+color(side)}>{side===black?'Black':'White'}</span>
            <div className="watch-team-jerseys" aria-hidden="true">{sidePlayers(rivalry,side).map(p=><PlayerJersey key={p.id} name={p.name} decorative/>)}</div>
            <strong className="watch-team-name">{playerName(rivalry,side)}</strong>
          </div>
          <div className="watch-score-value">
            <strong key={burst?.side===side?burst.goal.id:side}>{scores[side]}</strong>
            {point===side && !ended && <span className="watch-match-point"><Flame size={12} aria-hidden="true"/>Match point</span>}
          </div>
          <div className="watch-goal-progress" aria-label={scores[side]+' goals for '+playerName(rivalry,side)} title="Goal counter">
            {goals.filter(goal=>creditedSide(goal)===side).map((goal,i)=><span className="watch-goal-bead" key={goal.id} title={`Goal ${i+1} · ${GOAL_LABELS[goalKind(goal.flags)]} · ${clock(goal.elapsed_ms)}`}><GoalBall flags={goal.flags} size={23}/></span>)}
            {Array.from({length:Math.max(0,10-scores[side])},(_,i)=><span className="watch-goal-bead" key={'empty-'+i} aria-hidden="true"><i/></span>)}
          </div>
        </div>)}
        <span className="watch-versus" aria-hidden="true">VS</span>
        {burst && !ended && shot && <div key={burst.goal.id} className={'watch-goal-burst watch-goal-'+color(burst.side)+' watch-burst-'+shot.kind} role="status">
          <GoalBall flags={burst.goal.flags} size={28}/>
          <strong>{shot.kind==='regular'?'GOAL!':shot.kind==='own'?'OWN GOAL!':GOAL_LABELS[shot.kind].toUpperCase()+'!'}</strong>
          <span>{playerName(rivalry,burst.side)} · {burst.goal.rung}</span>
        </div>}
      </div>
      <footer className="watch-arena-footer">
        <span><Timer size={16} aria-label="Match clock"/><b><MatchClock game={game}/></b>{(game.paused_at || ended) && <small>{game.paused_at?'Clock stopped':'Full time'}</small>}</span>
        <span className="watch-ball-mark" aria-hidden="true"><GoalBall size={28}/></span>
        <span><CircleDot size={15} aria-hidden="true"/><b>{goals.length}</b><small>{goals.length===1?'Goal':'Goals'}</small></span>
      </footer>
      {!ended&&!game.tournament?.start.a&&!game.tournament?.start.b&&<LiveEloStakes key={game.id} rivalry={rivalry} scores={scores}/>}
    </section>} timeline={<Timeline game={game} rivalry={rivalry} compact confirmedId={burst?.goal.id}/>}/>
  </div></GameCommentsProvider>;
}
