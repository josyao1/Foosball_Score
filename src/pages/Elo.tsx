import { useSeasonSwitch } from '../components/SeasonSwitch';
import { SeasonReset } from '../components/SeasonReset';
import { SEASON_ONE_START } from '../lib/seasons';
import { leagueDays } from '../lib/weeklyFeature';
import { RatingDialog } from '../components/RatingDialog';
import { EloWeeklyGames } from '../components/EloWeeklyGames';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { ELO_MODES, MIN_ELO_STANDINGS_GAMES, qualifiedStandings, weeklyMovers, eloDelta, eloNumber, formatRecord } from '../lib/elo';
import { opponentElo, scheduleRank, type Schedule } from '../lib/schedule';
import { useElo, useSinglesSchedule } from '../lib/useElo';
import { useProfile } from '../lib/profile';
import { matchesProfile } from '../lib/participants';
import { playerAppearance } from '../lib/playerAppearance';
import { PlayerJersey } from '../components/PlayerJersey';
import './elo.css';

function ScheduleLabel({schedule}:{schedule?:Schedule}) {
  if (!schedule) return null;
  return <span className="elo-sos" title={`1v1 strength of schedule · ${opponentElo(schedule)} avg. opponent Elo · ${schedule.games} games`}> · SOS {scheduleRank(schedule)}</span>;
}

export function Elo() {
  const [params,setParams] = useSearchParams(), selected = useProfile();
  const mode = ELO_MODES.find(m=>m.id===params.get('mode'))?.id ?? 'all';
  const {today,launched,archived,seasonSwitch} = useSeasonSwitch();
  const data = useElo(mode,archived);
  const standings = qualifiedStandings(data.rows);
  const movers = weeklyMovers(standings);
  const schedules = useSinglesSchedule(archived);
  const calibrated='calibrationCutoff' in data;
  const [viewing,setViewing] = useState<string|null>(null);
  function selectMode(id:typeof mode) {
    const next=new URLSearchParams(params);
    if(id==='all')next.delete('mode');
    else next.set('mode',id);
    setParams(next,{preventScrollReset:true});
    setViewing(null);
  }
  const openPlayer = (id:string) => { setViewing(id); };
  const row = standings.find(r=>r.player.id===viewing);
  return <section className="elo-page">
    <header className="elo-heading"><div><h1>Elo</h1></div>{seasonSwitch}</header>
    {!launched && <SeasonReset profile={selected} mode={mode} today={today}/>}
    <nav className="elo-modes" aria-label="Elo game format">{ELO_MODES.map(m=><button key={m.id} aria-label={m.label} aria-pressed={mode===m.id} onClick={()=>selectMode(m.id)}>{m.id==='solo'?<><span className="elo-mode-prefix">Solo · </span>1v1</>:m.label}</button>)}</nav>
    {!archived && <>
    {(movers.risers.length>0 || movers.fallers.length>0) && <>
    <div className="elo-week-head"><h2>This week’s movers</h2><span>Since {data.weekStart===SEASON_ONE_START?'Season 1 kickoff':leagueDays(data.weekStart)[0]} · Pacific time</span></div>
    <div className="elo-movers">{[{title:'Climbing',rows:movers.risers,up:true},{title:'Losing ground',rows:movers.fallers,up:false}].filter(group=>group.rows.length).map(group=><section key={group.title} className={`elo-mover ${group.up?'is-up':'is-down'}`}><header>{group.up?<ArrowUpRight size={20}/>:<ArrowDownRight size={20}/>}<h3>{group.title}</h3></header><ol>{group.rows.map((r,i)=><li key={r.player.id}><button onClick={()=>openPlayer(r.player.id)}><span className="elo-mover-person"><PlayerJersey name={r.player.name} appearance={playerAppearance(r.player)} decorative/><span>{r.player.name}<small>{r.weekGames?`${r.weekGames} rated ${r.weekGames===1?'game':'games'}`:calibrated?'No games since cutover':'Opponent results'}</small></span></span><strong className={i===0?'elo-mover-top':''}>{eloDelta(r.weekDelta)}</strong></button></li>)}</ol></section>)}</div>
    </>}
    <EloWeeklyGames impacts={[...data.impacts.values()]} weekStart={data.weekStart}/>
    </>}
    <section className="elo-standings" aria-label="Elo standings"><header><h2>{archived?'Final rankings':'The rankings'}</h2></header>
      <table><thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col" className="elo-format-col">1v1</th><th scope="col" className="elo-format-col">2v2</th><th scope="col" className="elo-rating-col">Rating</th><th scope="col" className="elo-week-col">{archived?'Peak':'Week ±'}</th></tr></thead><tbody>{standings.map((r,i)=><tr key={r.player.id} onClick={()=>openPlayer(r.player.id)} data-rating-break={i>0 && r.played>0 && standings[i-1].played>0 && standings[i-1].rating-r.rating>=150 || undefined} className={matchesProfile(r.player,selected)?'is-you':undefined}><td>{r.rank===null?'—':`#${r.rank}`}</td><th scope="row"><button className="elo-player" aria-haspopup="dialog"><PlayerJersey name={r.player.name} appearance={playerAppearance(r.player)} decorative/><span><b>{r.player.name}{matchesProfile(r.player,selected)&&<em>You</em>}</b><small>{r.played ? `${r.wins}W–${r.losses}L${r.draws?` · ${r.draws}D`:''} · ${r.played} ${r.played===1?'game':'games'}`:'Not rated yet'}{mode!=='team'&&<ScheduleLabel schedule={schedules.get(r.player.id)}/>}</small><span className="elo-mobile-records"><span>1v1 <b>{formatRecord(r.records.singles)}</b></span><span>2v2 <b>{formatRecord(r.records.doubles)}</b></span></span></span></button></th><td className="elo-format-col">{formatRecord(r.records.singles)}</td><td className="elo-format-col">{formatRecord(r.records.doubles)}</td><td className="elo-rating">{r.played?eloNumber(r.rating):'—'}</td>{archived?<td>{r.played?eloNumber(r.peak):'—'}</td>:<td className={r.weekDelta>=.05?'elo-positive':r.weekDelta<=-.05?'elo-negative':''}>{r.weekGames||Math.abs(r.weekDelta)>=.05?eloDelta(r.weekDelta):'—'}</td>}</tr>)}</tbody></table>
      {!standings.length&&<p className="elo-empty">No players have qualified yet.</p>}
    </section>
    <details className="elo-method"><summary>How these ratings work</summary>
      <p>Rankings require {MIN_ELO_STANDINGS_GAMES} completed games, including at least one 1v1.</p>
      <p>{archived?'Records through the end of Season 0.':'Format records are all-time.'} 1v2 and 2v2 games count separately. {calibrated&&'Earlier ratings are frozen at the cutover. New Elo changes occur only when you play.'}</p><p>{calibrated?'Historical calibration · fixed game-time Elo from the cutover onward.':'Schedule-adjusted ratings · results, margins and opponents.'}</p>{calibrated?<><p>Ratings up to {new Date(data.calibrationCutoff as string).toLocaleString('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})} Pacific were calibrated using the original schedule-adjusted Bradley–Terry model. Those historical values, peaks and per-game adjustments are preserved as a fixed snapshot.</p><p>After the cutoff, every finished game uses the players’ Elo just before that match. K = 32 × margin weight × format weight, with a team’s point swing shared equally among its players. Only the participating players move. Results are never retroactively boosted when an old opponent becomes stronger.</p><p>1v1 counts fully, 2v2 counts half and 1v2 a quarter. A team with an extra player has a 100-point advantage in the win probability. Each board tracks its own ratings.</p><p>In 2v2, the lower-rated teammate counts for 70% of the pair’s strength and the higher-rated teammate counts for 30%. We give the resulting win probability the weight of four games, then blend in up to three previous results between those exact pairs since the cutoff. Both teammates gain or lose the same points.</p><p>Weekly moves include only games completed since the cutover. Editing a post-cutover result replays the subsequent Elo sequence; changes to pre-cutover records do not silently alter the frozen calibration.</p></>:<><p>This is a schedule-adjusted rating on the Elo scale, using a regularized Bradley–Terry model. All completed results are fitted together, so beating someone who beats strong opponents improves the evidence for your own rating. Reordering the same results does not change the final table.</p><p>Everyone starts at 1,500 with a 200-point prior spread. Small samples stay closer to 1,500 rather than receiving a large beginner bonus. A win by two or fewer has normal weight; larger margins increase that weight up to 2× at a ten-goal margin. No one result guarantees a particular ranking.</p><p>1v1 is the strongest individual evidence. A 2v2 result gets half the weight, and a 1v2 gets a quarter. Team strength uses the average of its players, with a 100-point advantage for the extra player in 2v1. These weights and the team advantage are initial settings for review, not values validated against this league.</p><p>All games, Solo (strict 1v1), and Team (2v2 and 1v2) are separate fits. You must have a completed 1v1 to appear in any table; team-only players’ results still count for their opponents. The record columns show 1v1 and 2v2 records.</p><p>Weekly change compares the current rating with the fit before the start of the Pacific week. Opponents’ new results can move your rating even if you haven’t played. Game changes compare the whole fit immediately before and after that game finished, without using future games. Editing an old result recalculates subsequent history.</p></>}</details>
    {row&&<RatingDialog archived={archived} row={row} impacts={data.impacts} format={ELO_MODES.find(m=>m.id===mode)?.label} onClose={()=>setViewing(null)}/>}
  </section>;
}
