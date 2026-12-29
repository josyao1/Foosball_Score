import { canScramble, repeatSetup, scrambleSetup, type Setup } from '../lib/gameStart';
import { NewGameDialog } from '../components/NewGameDialog';
import { MatchClock } from '../components/MatchClock';
import { BackLink } from '../components/PageHistory';
import {AttachTournamentGame} from '../components/AttachTournamentGame';
import { ScoringNotice } from '../components/ScoringNotice';
import { useGoalRecovery } from '../lib/useGoalRecovery';
import { lastScoringScreen, readAction, savedNear, saveSession, scoringKey } from '../lib/scoringSession';
import { useGamePresence } from '../lib/useSpectatorCount';
import { FinishedGoalTimeline } from '../components/FinishedGoalTimeline';
import {GameCommentsProvider} from '../lib/useGameComments';
import {CommentsDisclosure,CommentsJump,GameComments} from '../components/GameComments';
import { GameEloImpact } from "../components/GameEloImpact";
import { SlackNotificationChoice } from '../components/SlackNotificationChoice';
import { GameResult } from '../components/GameResult';
import { GoalBall } from '../components/GoalBall';
import { GameColors, useLocalGameColors } from '../lib/GameColors';
import { MatchTicketActions } from '../components/MatchTicketActions';
import { TeamPositions } from '../components/TeamPositions';
import { useProfile } from '../lib/profile';
import {useAutoFinishGame} from '../lib/useAutoFinishGame';
import {useGameSlackChoice} from '../lib/useGameSlackChoice';
import { matchesProfile, sidePlayers } from '../lib/participants';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigationType, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  RotateCcw, Shuffle, Swords,
  ArrowDownUp,
  Contrast,
  Flag,
  Undo2,
  Timer,
  Pause,
  Play,
  Trophy,
  CircleCheck,
  ChevronDown,
  Trash2,
} from "lucide-react";
import { WinningGameDialog } from "../components/WinningGameDialog";
import { selectedMoment } from "../lib/records";
import { gameDate, gameTime } from "../lib/time";
import { useStore } from "../lib/store";
import { changeGoal, removeGoal } from "../lib/mutations";
import {
  clock,
  creditedSide,
  duration,
  isWinningScore,
  orderedGoals,
  gameScore,
  winner,
} from "../lib/stats";
import { playerName } from "../lib/types";
import type { Game, Goal, Rung, Side } from "../lib/types";
import { useDesign } from "../components/SiteDesign";
import { TableScorer } from "../components/TableScorer";
import { LiveScoringLayout } from "../components/LiveScoringLayout";
import { GoalDialog } from "../components/GoalDialog";
import { ManageGoals } from "../components/ManageGoals";
import { ConfirmDialog } from "../components/Dialog";
import { Momentum, RungStats, Timeline } from "../components/GameReport";
import './game-heading.css';
import {isPlayoff} from '../lib/promotion'
import {playoffState} from '../lib/playoffSeries'
import {SEASON_ONE_START,SEASON_ONE_DAY} from '../lib/seasonDates'
import {useAvailabilityDate} from '../lib/playerAvailability'
import {PlayoffStart} from '../components/PlayoffStart'
import {eligible} from '../lib/tournaments'
type Rematch = {gameId:string;previous:Record<Side,number>};
export function GamePage() {
  const {id}=useParams();
  const [rematch,setRematch]=useState<Rematch|null>(null);
  return <GameScreen key={id} rematch={rematch} setRematch={setRematch}/>;
}
function GameScreen({rematch,setRematch}:{rematch:Rematch|null;setRematch:(next:Rematch|null)=>void}) {
  const design=useDesign();
  const location = useLocation();
  const kickoff = useNavigationType() === "PUSH" && location.state?.kickoff === true;
  const [searchParams] = useSearchParams();
  const recordKey = searchParams.get("record");
  const focusGoal = searchParams.get("goal");
  const watchReplay = searchParams.get("play") === "1";
  const { id } = useParams(),
    store = useStore(),
    navigate = useNavigate();
  const [fallback]=useState(()=>store.cloud && !store.hasLoaded ? lastScoringScreen(id) : null);
  const cached=!store.hasLoaded ? fallback : null;
  const shared = (store.allGames??store.games).find(g=>g.id===id) ?? cached?.game;
  const [restored] = useState(()=>shared ? readAction(shared) : null);
  const recoveredDraft = restored?.kind==='goal' ? restored : null;
  const [draft, setDraft] = useState<Goal | null>(recoveredDraft?.goal ?? null);
  const recovery = useGoalRecovery(shared, Boolean(draft));
  const game = recovery.game;
  const today=useAvailabilityDate();
  const playoffClosed=game && isPlayoff(game) && today>=SEASON_ONE_DAY;
  const unsynced = recovery.pending.length > 0;
  const blockChanges = store.busy || unsynced || recovery.offline;
  const actionKey = game ? scoringKey(game)+':action' : '';
  const [editing, setEditing] = useState(recoveredDraft?.editing ?? false),
    [openingRevision, setOpeningRevision] = useState(restored?.revision ?? 0),
    [confirmationGame, setConfirmationGame] = useState<Game | null>(restored ? game ?? null : null),
    [confirm, setConfirm] = useState<"finish" | "discard" | "undo" | "delete" | null>(
      restored && restored.kind!=='goal' && restored.kind!=='remove' ? restored.kind : null,
    ),
    [removing, setRemoving] = useState<Goal | null>(restored?.kind==='remove' ? game?.goals.find(g=>g.id===restored.goalId) ?? null : null),
    [winningGame,setWinningGame] = useState<Game|null>(null),
    [dismissedWin,setDismissedWin] = useState<string|null>(null);
  const [notifySlack,setNotifySlack] = useGameSlackChoice(id??'');
  const [tableDraft, setTableDraft] = useState(recoveredDraft?.table ?? false);
  const keepDraft=useCallback((goal:Goal)=>{
    if(shared && !shared.ended_at) saveSession(actionKey,{kind:'goal',goal,editing,table:tableDraft,revision:openingRevision});
  },[actionKey,editing,tableDraft,openingRevision,shared]);
  useLayoutEffect(()=>{
    if (!actionKey || draft) return;
    if (removing && !shared?.ended_at) saveSession(actionKey,{kind:'remove',goalId:removing.id,revision:openingRevision});
    else if(confirm && confirm!=='delete' && !shared?.ended_at) saveSession(actionKey,{kind:confirm,revision:confirmationGame?.revision});
    else saveSession(actionKey,null);
  },[actionKey,confirm,confirmationGame,removing,draft,openingRevision,shared?.ended_at]);
  const [localFlip, flipColors] = useLocalGameColors(id ?? '');
  const profile = useProfile();
  const [orientation, setOrientation] = useState<{context:string;near:Side}|null>(null);
  const [pauseError, setPauseError] = useState('');
  const [confirmation, setConfirmation] = useState<{gameId: string; goal: Goal} | null>(null);
  const [rerun, setRerun] = useState<{gameId:string; setup:Setup; shuffle:boolean} | null>(null);
  const [lastLiveId, setLastLiveId] = useState<string | null>(null);
  const r = store.rivalries.find((r) => r.id === game?.rivalry_id) ?? cached?.rivalry;
  useLayoutEffect(()=>{
    if(!store.cloud || !store.hasLoaded) return;
    if(shared && r && !shared.ended_at) saveSession('tabletalk.last-scorer',{game:shared,rivalry:r});
    else if(lastScoringScreen(id)) saveSession('tabletalk.last-scorer',null);
  },[store.cloud,store.hasLoaded,shared,r,id]);
  const blackSide = game?.lineup?.black_side ?? 'a';
  const colorsFlipped = (blackSide === 'b') !== localFlip;
  const preferredNear:Side = r && sidePlayers(r,'b').some(person=>matchesProfile(person,profile)) ? 'b'
    : r && sidePlayers(r,'a').some(person=>matchesProfile(person,profile)) ? 'a' : blackSide;
  const orientationContext = JSON.stringify([id,profile,preferredNear]);
  // A new game/profile gets its own default; score updates never undo a manual flip.
  if (orientation && orientation.context !== orientationContext) setOrientation(null);
  const scoringNear = orientation?.context === orientationContext ? orientation.near : savedNear(orientationContext,preferredNear);
  const flipScoringSides = () => {
    const near=scoringNear==='a'?'b':'a';
    saveSession('tabletalk.near:'+orientationContext,near);
    setOrientation({context:orientationContext,near});
  };
  const autoFinishSeconds = useAutoFinishGame(shared,blockChanges||playoffClosed||Boolean(draft||removing||confirm),notifySlack,async (finished,options)=>{
    await store.saveGame(finished,options);
    setWinningGame(null);setConfirm(null);
  });
  const {count:spectatorCount,otherScorer} = useGamePresence(game && r && !game.ended_at && !game.deleted_at && !r.deleted_at ? game.id : undefined, 'scorer');
  const panel = useRef<HTMLElement>(null);
  const startedGame = (kickoff || restored || cached) && game && !game.ended_at ? game.id : null;
  useEffect(() => {
    if (!startedGame || !panel.current?.scrollIntoView) return;
    const frame = requestAnimationFrame(() => panel.current?.scrollIntoView({
      block: 'center',
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    }));
    return () => cancelAnimationFrame(frame);
  }, [startedGame]);
  useEffect(() => {
    if (id && game && !game.ended_at) setLastLiveId(id);
  }, [id, game?.ended_at]);
  useEffect(() => {
    if (!rematch) return;
    const timer = window.setTimeout(() => setRematch(null), 420);
    return () => window.clearTimeout(timer);
  }, [rematch]);
  useEffect(() => {
    if (recordKey || watchReplay || focusGoal) document.getElementById("momentum")?.scrollIntoView?.({ block: "start" });
  }, [id, recordKey, watchReplay, focusGoal, game?.ended_at]);
  useEffect(() => {
    if (!game || game.ended_at || game.paused_at || !isWinningScore(gameScore(game)) ||
      draft || confirm || removing || winningGame || blockChanges ||
      dismissedWin === `${game.id}:${game.revision}`) return;
    setWinningGame(game);
  }, [game,draft,confirm,removing,winningGame,blockChanges,dismissedWin]);
  if (!game || !r)
    return (
      <div className="empty-state">
        <h1>Game not found</h1>
        <Link className="button primary" to="/rivalries">
          All rivalries
        </Link>
      </div>
    );
  const highlight = selectedMoment(game, recordKey);
  const live = !game.ended_at,
    s = gameScore(game),
    w = winner(game),
    won = isWinningScore(s),
    last = orderedGoals(game.goals).at(-1);
  const scoringDisabled = Boolean(playoffClosed) || store.busy || recovery.conflict || recovery.failed || Boolean(game.paused_at) || (!game.lineup && (['a','b'] as const).some(side => sidePlayers(r, side).length === 2));
  function beginGoal(side: Side, rung: Rung, fromTable = false) {
    if (scoringDisabled || draft || !live) return;
    setTableDraft(fromTable);
    const tapped = Date.now();
    setOpeningRevision(game!.revision);
    setEditing(false);
    setDraft({
      id: crypto.randomUUID(),
      actor_side: side,
      lineup: game!.lineup ?? null,
      rung,
      flags: [],
      elapsed_ms: duration(game!, tapped),
      occurred_at: new Date(
        Math.max(tapped, Date.parse(game!.started_at)),
      ).toISOString(),
    });
  }
  async function saveGoal(goal: Goal) {
    if (editing) {
      if (recovery.offline) throw new Error('Reconnect to save this correction. Your draft is still here.');
      await store.saveGame(changeGoal(game!,openingRevision,goal,true));
    }
    else {
      await recovery.add(goal,openingRevision);
      setConfirmation({gameId: game!.id, goal});
    }
  }
  const confirmedGoal = live && confirmation?.gameId === game.id && last?.id === confirmation.goal.id
    ? confirmation.goal : undefined;
  function openConfirm(kind: "finish" | "discard" | "undo" | "delete") {
    setConfirmationGame(game!);
    setConfirm(kind);
  }
  const cg = confirmationGame ?? game,
    cs = gameScore(cg),
    clast = orderedGoals(cg.goals).at(-1);

  const pauseControl = <div className="pause-action"><button type="button" className={`table-tool game-pause${game.paused_at ? ' is-paused' : ''}`}
    disabled={blockChanges || Boolean(draft || confirm || winningGame || removing)}
    onClick={()=>{setPauseError('');void store.setGamePaused(game,!game.paused_at).catch(e=>setPauseError(e instanceof Error ? e.message : 'Could not update pause.'));}}>
    {game.paused_at ? <Play size={15}/> : <Pause size={15}/>}{game.paused_at ? 'Resume game' : 'Pause game'}
  </button>{pauseError && <small role="alert">{pauseError}</small>}</div>;
  const playoff=isPlayoff(game) ? playoffState(store) : undefined;
  const canDelete = !game.tournament || (playoff?.series.games.at(-1)?.id===game.id && Date.now()<SEASON_ONE_START);
  const gameClock = (<div className="game-clock">
          <Timer size={16} />
          <span><MatchClock game={game}/></span>{game.paused_at && <strong className="paused-label">Paused</strong>}
          <span className="clock-rule">First to 10 · win by 2</span>
        </div>);


  return (
    <GameCommentsProvider key={game.id} game={shared!} rivalry={r} players={store.players??[]}><GameColors.Provider value={live && colorsFlipped}>
      {isPlayoff(game) ? <Link to="/promotion" className="back-link">← Promotion playoff</Link> :
        <BackLink to={`/rivalry/${r.id}`}>{`${r.player_a} vs ${r.player_b}`}</BackLink>}
      <div className={`section-heading game-heading${live ? "" : " result-heading"}`}>
        <div>
          <h1>{live && !game.paused_at && <i className="dot live-dot" aria-hidden="true"/>}{playoff ? 'Playoff · Game '+game.tournament!.number : live ? "Live game" : "Game result"}</h1>
          <p>
            {gameDate(game.started_at)} ·{" "}
            {gameTime(game.started_at)} {playoff && <span className="game-number"> · {playoff.winner?playoff.winner.name+' wins '+[...playoff.series.wins].sort((a,b)=>b-a).join('–'):'Aiden '+playoff.series.wins.join('–')+' Frank'}</span>}{game.tournament && !playoff && <span className="game-number"> · Game {game.tournament.number}</span>}
          </p>
        </div>
        {(!live || game.tournament) && <nav className="game-shortcuts" aria-label="Game shortcuts">
          {!live && playoff && !playoff.winner && Date.now()<SEASON_ONE_START &&
            (playoff.live ? <Link to={'/game/'+playoff.live.id}>Resume game {playoff.next}</Link> : <PlayoffStart number={playoff.next} compact/>)}
          {!live && !isPlayoff(game) && <>
            <Link to={`/rivalry/${r.id}`}><Swords size={15} aria-hidden="true"/>Rivalry</Link>
            <button type="button" onClick={()=>setRerun({gameId:game.id,setup:repeatSetup(r,game),shuffle:false})}>
              <RotateCcw size={15} aria-hidden="true"/>Play again
            </button>
          </>}
          {game.tournament && !isPlayoff(game) && <Link className="bracket-link" to={`/tournaments/${game.tournament.id}`}>
            <Trophy size={15} aria-hidden="true"/>Tournament
          </Link>}
          {!live && <CommentsJump/>}
        </nav>}
        {!live && <div className="game-heading-actions">
          {!game.tournament && sidePlayers(r,'a').length===sidePlayers(r,'b').length &&
            <AttachTournamentGame key={game.id} game={game} rivalry={r}/>}
          <MatchTicketActions game={game} rivalry={r} mode="share"/>
        </div>}
      </div>
      {game.tournament && <>
        {game.tournament.out && <p className="game-handicap">{store.players?.find(p=>p.id===game.tournament?.out)?.name} out for this game</p>}
        {!eligible(game) && <p className="game-handicap">Started {game.tournament.start.a}–{game.tournament.start.b} · Tournament only · No league stats or Elo</p>}
        {live && playoffClosed && <p role="status">The playoff closed on January 1. Discard this unfinished game to free the table.</p>}
        {live && !playoffClosed && <SlackNotificationChoice checked={notifySlack} onChange={setNotifySlack}/>}
        {!store.cloud && game.tournament.notice && <details open><summary>Slack preview · Nothing sent</summary><p style={{whiteSpace:'pre-line'}}>{game.tournament.notice}</p></details>}
      </>}
      {!live && unsynced && <ScoringNotice game={game} rivalry={r} recovery={recovery} busy={store.busy} otherScorer={false}/>}
      {!live ? <><GameResult key={game.id} game={game} rivalry={r} tournament={game.tournament && store.tournaments?.find(t=>t.id===game.tournament?.id)} games={store.allGames??store.games} animate={lastLiveId === game.id}/>{eligible(game)&&<GameEloImpact gameId={game.id}/>}</>
        : <section ref={panel} className={`live-score-panel scorer-layout-${design.scorerLayout} is-live`}>
        <ScoringNotice game={game} rivalry={r} recovery={recovery} busy={store.busy} otherScorer={otherScorer}/>
        <TableScorer syncLabel={unsynced ? recovery.conflict ? 'Exit to review goals' : recovery.pending.length+' unsynced' : otherScorer ? 'Another scorer' : recovery.offline ? 'Offline' : undefined} spectatorCount={spectatorCount} key={game.id} game={game} rivalry={r} scores={s} disabled={scoringDisabled}
          centralClock near={scoringNear}
          colorControl={<button type="button" className="table-tool live-color-flip" aria-pressed={localFlip}
            onClick={flipColors} title="Swap black and white for this game on this device">
            <Contrast size={15} aria-hidden="true"/><span>Flip colors</span></button>}
          flipControl={<button type="button" className="table-tool live-table-flip"
            onClick={flipScoringSides} title="Switch the top and bottom teams">
            <ArrowDownUp size={15} aria-hidden="true"/>Flip sides</button>}
          promptPaused={Boolean(draft || winningGame || confirm || removing)}
          busy={blockChanges} onSave={store.saveGame} pauseControl={pauseControl}
          onGoal={(side, rung) => beginGoal(side, rung, true)}>{gameClock}</TableScorer>
        <LiveScoringLayout spectatorCount={spectatorCount} rivalry={r} lineup={game.lineup} scores={s}
            near={scoringNear}
            rematchFrom={rematch?.gameId === game.id && !game.goals.length ? rematch.previous : undefined}
            clock={gameClock}
            whitePositions={<TeamPositions onlySide="b" defenseFirst={scoringNear === 'b'} game={game} rivalry={r} busy={blockChanges || Boolean(game.paused_at)} onSave={store.saveGame}/>}
            blackPositions={<TeamPositions onlySide="a" defenseFirst={scoringNear === 'a'} game={game} rivalry={r} busy={blockChanges || Boolean(game.paused_at)} onSave={store.saveGame}/>}
            disabled={scoringDisabled} onGoal={beginGoal}
            pulse={confirmedGoal && {id: confirmedGoal.id, side: creditedSide(confirmedGoal)}}/>
            {won && (
              <div className="winning-notice" role="status">
                <Trophy size={16} />
                {w ? playerName(r, w) : ""} has the winning score. {autoFinishSeconds !== null && (autoFinishSeconds > 0 ? `Auto-finishing in ${autoFinishSeconds}s.` : "Finishing when ready…")}
              </div>
            )}
            <div className="scoring-actions">
              <button
                className="button secondary"
                disabled={!last || scoringDisabled || blockChanges}
                onClick={() => openConfirm("undo")}
              >
                <Undo2 size={17} />
                Undo goal
              </button>
              <button
                className="button primary"
                disabled={!game.goals.length || scoringDisabled || blockChanges || (isPlayoff(game) && !won)}
                onClick={() => openConfirm("finish")}
              >
                <Flag size={17} />
                Finish game
              </button>
            </div>
            <ManageGoals key={"manage-"+game.id} game={game} rivalry={r} disabled={blockChanges}
              onEdit={goal=>{setOpeningRevision(game.revision);setEditing(true);setDraft(goal);}}
              onRemove={goal=>{setOpeningRevision(game.revision);setRemoving(goal);}}/>
            <CommentsDisclosure/>
      </section>}
      {live ? (
        <div className="live-bottom live-feed-layout">
          <Timeline
            game={game}
            rivalry={r}
            compact
            confirmedId={confirmedGoal?.id}
            onEdit={game.paused_at || blockChanges ? undefined : (g) => {
              setOpeningRevision(game.revision);
              setEditing(true);
              setDraft(g);
            }}
          />
          <div className="live-game-footer">
            <details className="game-help">
            <summary>Scoring help</summary>
            <p>
              Tap a rung. Goals save after 3 seconds. Changing a special flag
              restarts the countdown. Own goals go to the other player.
            </p>
            <p>
              Pause freezes the clock across devices. Resume when you’re ready;
              leaving this page alone does not pause it.
            </p>
            </details>
            <span className="save-status">
              {!unsynced && !recovery.offline && !store.busy && <CircleCheck size={14} />}
              {unsynced ? "Waiting for confirmation" : recovery.offline ? "Offline" : store.busy
                ? "Saving…"
                : store.cloud
                  ? "Saved to the shared table"
                  : "Saved on this browser"}
            </span>
            <button
              className="text-button muted"
              disabled={blockChanges}
              onClick={() => openConfirm("discard")}
            >
              <Trash2 size={14} />
              Discard game
            </button>
          </div>
        </div>
      ) : (
        <>
          {!game.tournament && canScramble(r) && <div className="result-replay-actions">
            <button className="button secondary" onClick={()=>setRerun({gameId:game.id,setup:scrambleSetup(r),shuffle:true})}>
              <Shuffle size={16}/>Scramble teams
            </button>
          </div>}
          <div className="game-report-overview">
            <Momentum key={`${game.id}-${recordKey}`} game={game} rivalry={r} highlight={highlight} watchMoment={watchReplay} focusGoal={focusGoal} />
            <RungStats game={game} rivalry={r} />
          </div>
          <FinishedGoalTimeline key={game.id}>
            <summary>
              <span className="finished-timeline-ball" aria-hidden="true"><GoalBall size={30}/></span>
              <span className="finished-timeline-label">
                <h2>Goal timeline</h2>
                <span className="muted">{game.goals.length} {game.goals.length === 1 ? 'goal' : 'goals'}</span>
              </span>
              <span className="finished-timeline-action">
                <span className="timeline-show-label">View goals</span>
                <span className="timeline-hide-label">Hide goals</span>
                <ChevronDown size={18} aria-hidden="true"/>
              </span>
            </summary>
            <Timeline
            game={game}
            rivalry={r}
            onEdit={playoffClosed ? undefined : (g) => {
              setOpeningRevision(game.revision);
              setEditing(true);
              setDraft(g);
            }}
            onRemove={playoffClosed ? undefined : (g) => {
              setOpeningRevision(game.revision);
              setRemoving(g);
            }}
            />
          </FinishedGoalTimeline>
          <GameComments archive/>
        </>
      )}
      {!live && canDelete && <div className="danger-actions"><button className="text-button muted" disabled={store.busy} onClick={()=>openConfirm('delete')}><Trash2 size={15}/>Delete game</button></div>}
      {confirm==='delete'&&<ConfirmDialog title="Delete game?" description={isPlayoff(cg)?'Remove this result from the series, records and Elo? This game number will reopen. Restoring from Backlog counts it as a regular single.':`Delete this game (${gameScore(cg).a}–${gameScore(cg).b})? It’ll move to the backlog and stop counting toward stats until restored.`} confirm="Delete game" danger onClose={()=>setConfirm(null)} onConfirm={async()=>{await store.deleteGame(cg);navigate(isPlayoff(cg)?'/promotion':`/rivalry/${r.id}`, {replace:true})}}/>}
      {rerun && rerun.gameId === id && !live && <NewGameDialog fromTournament={!!game.tournament}
        initial={rerun.setup} scrambleFrom={rerun.shuffle ? r : undefined} onClose={()=>setRerun(null)}/>}
      {!playoffClosed && winningGame && winningGame.id === id && <WinningGameDialog
        autoFinishSeconds={autoFinishSeconds}
        notifySlack={notifySlack}
        onNotifySlackChange={setNotifySlack}
        snapshot={winningGame}
        rivalry={r}
        onClose={acknowledged => {
          setDismissedWin(`${acknowledged.id}:${acknowledged.revision}`);
          setWinningGame(null);
        }}
        onScramble={() => {
          setWinningGame(null);
          setRerun({gameId:game.id,setup:scrambleSetup(r),shuffle:true});
        }}
        onRematch={(next, created) => {
          if (!next.goals.length) setRematch({gameId: next.id, previous: s});
          setWinningGame(null);
          navigate(`/game/${next.id}`, {state: {kickoff: created}});
        }}
      />}
      {draft && (
        <GoalDialog
          key={draft.id}
          goal={draft}
          restored={recoveredDraft?.goal.id===draft.id}
          onDraft={keepDraft}
          rivalry={r}
          editing={editing}
          currentScore={tableDraft && !editing ? s : undefined}
          onSave={saveGoal}
          onClose={() => setDraft(null)}
        />
      )}
      {confirm === "finish" && (
        <ConfirmDialog
          title={cs.a === cs.b ? "Finish as a draw?" : "Finish game?"}
          description={`${r.player_a} ${cs.a} – ${cs.b} ${r.player_b}. ${isWinningScore(cs) ? "The winning score has been reached." : "This is an early finish."} ${eligible(game)?'The result will count toward this rivalry.':'Tournament only. No league stats or Elo.'}`}
          confirm="Save result"
          content={pending => <SlackNotificationChoice checked={notifySlack} onChange={setNotifySlack} disabled={pending}/>}
          onClose={() => setConfirm(null)}
          onConfirm={async () => {
            const end = Math.max(
              Date.now(),
              ...cg.goals.map((g) => Date.parse(g.occurred_at)),
            );
            await store.saveGame({
              ...cg,
              ended_at: new Date(end).toISOString(),
            }, {notifySlack});
          }}
        />
      )}
      {confirm === "undo" && clast && (
        <ConfirmDialog
          title="Undo the last goal?"
          description={`Remove the goal at ${clock(clast.elapsed_ms)} and restore the previous score.`}
          confirm="Undo goal"
          onClose={() => setConfirm(null)}
          onConfirm={async () => {
            await store.saveGame(removeGoal(game, cg.revision, clast.id));
          }}
        />
      )}
      {confirm === "discard" && (
        <ConfirmDialog
          title="Discard this game?"
          description="This removes the unfinished game, its goals, and its comments. It will not count toward the rivalry."
          confirm="Discard game"
          danger
          onClose={() => setConfirm(null)}
          onConfirm={async () => {
            await store.discardGame(cg);
            navigate(isPlayoff(cg)?'/promotion':cg.tournament?'/tournaments/'+cg.tournament.id:`/rivalry/${r.id}`, {replace:true});
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          title="Remove this goal?"
          description={`Remove the ${removing.rung} goal at ${clock(removing.elapsed_ms)}? The score and stats will be recalculated. Use Edit if only the player, rung, or shot type is wrong.`}
          confirm="Remove goal"
          danger
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await store.saveGame(
              removeGoal(game, openingRevision, removing.id),
            );
          }}
        />
      )}
    </GameColors.Provider></GameCommentsProvider>
  );
}
