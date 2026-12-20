import { trainingTime } from '../lib/training';
import { ResumeTraining } from './Training';
import { SEASON_ONE_START } from '../lib/seasons';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Star, UserRound } from 'lucide-react';
import { useStore } from '../lib/store';
import { useProfile, openProfilePicker } from '../lib/profile';
import { usePlayerAppearance } from '../lib/PlayerAppearanceContext';
import { allPlayers, matchesProfile, goalCredit, sidePlayers } from '../lib/participants';
import { formBook } from '../lib/formBook';
import { eloDelta, eloNumber, type EloRow } from '../lib/elo';
import { gameDate } from '../lib/time';
import { winner, gameScore, playingTime, playingTimeLabel, clock } from '../lib/stats';
import { otherSide, type Game, type Rivalry } from '../lib/types';
import type { useWeeklyFeature } from '../lib/useWeeklyFeature';
import { FormGuide } from './FormGuide';
import { HomeMatch } from './HomeMatch';
import { PlayerJersey } from './PlayerJersey';

type Games = ReturnType<typeof personalResults>;
export function personalResults(games: Game[], rivalries: Rivalry[], profile: string | null, now: number) {
  const parents = new Map(rivalries.filter(r => !r.deleted_at).map(r => [r.id, r]));
  return games.flatMap(game => {
    const rivalry = parents.get(game.rivalry_id);
    if (!rivalry || game.deleted_at || !game.ended_at || Date.parse(game.ended_at) > now) return [];
    const side = (['a', 'b'] as const).find(s => sidePlayers(rivalry, s).some(p => matchesProfile(p, profile)));
    if (!side) return [];
    const won = winner(game);
    const result: 'W' | 'L' | 'D' = won ? won === side ? 'W' : 'L' : 'D';
    return [{ game, rivalry, side, result,
      team: sidePlayers(rivalry, 'a').length > 1 || sidePlayers(rivalry, 'b').length > 1 }];
  }).sort((a, b) => Date.parse(b.game.ended_at!) - Date.parse(a.game.ended_at!) || b.game.id.localeCompare(a.game.id));
}

const record=(games:Games)=> ['W','L','D'].map(letter=>[letter,games.filter(g=>g.result===letter).length] as const).filter(([letter,count])=>letter!=='D'||count).map(([letter,count])=>count+letter).join('–');

function WeekSummary({player,weekly,goals,rating,practiceMs}:{
  player:{name:string;id:string};weekly:Games;goals:number;practiceMs:number;rating?:EloRow;
}){
  const wins=weekly.filter(r=>r.result==='W').length;
  const losses=weekly.filter(r=>r.result==='L').length;
  const draws=weekly.length-wins-losses;
  const rated=rating&&rating.played>0;
  return <section className="form-week" aria-label="Your week">
    <div className="week-lead">
      <Link className="week-profile" to="/profile">
        <PlayerJersey name={player.name} decorative/>
        <span><b role="heading" aria-level={2}>{player.name}</b><small>This week</small></span>
      </Link>
      <Link className="week-record" aria-label="Weekly record" to={'/players/'+encodeURIComponent(player.id)+'/games'}>
        <strong>{weekly.length?<>{wins}<em>W</em><i>–</i>{losses}<em>L</em></>:'—'}</strong>
        <small>{weekly.length} {weekly.length===1?'game':'games'}
          {draws>0?' · '+draws+(draws===1?' draw':' draws'):weekly.length>0?' · '+Math.round(100*wins/weekly.length)+'% won':''}
        </small>
      </Link>
      <Link className="week-elo" aria-label={rated?'Elo this week '+eloDelta(rating.weekDelta):'Elo this week · Play a 1v1 to join'} to="/elo?mode=all" title="Weekly Elo change · All games">
        <strong data-sign={rated&&Math.abs(rating.weekDelta)>=.05?Math.sign(rating.weekDelta):0}>{rated?eloDelta(rating.weekDelta):'—'}</strong>
        <small>Elo {rated&&eloNumber(rating.rating)} <ArrowUpRight size={12}/></small>
      </Link>
    </div>
    <div className="week-details">
      {[false,true].map(team=>{
        const subset=weekly.filter(r=>r.team===team);
        return <div key={String(team)}><b>{subset.length?record(subset):'—'}</b><small>{team?'Teams':'Singles'}</small></div>
      })}
      <Link to="/leaderboard?group=Goals&period=week"><b>{goals}</b><small>Goals</small></Link>
      <div><b>{playingTimeLabel(playingTime(weekly.map(r=>r.game))+practiceMs)}</b><small>Table time</small></div>
    </div>
  </section>
}

function RecentForm({results, playerId}:{results:Games;playerId:string}) {
  const [filter,setFilter]=useState('All');
  if (!results.length) return null;
  const entries=results.filter(r=>filter==='All'||r.team===(filter==='Teams')).slice(0,5);
  const mixed=entries.some(r=>r.team);
  return <section className="recent-form" aria-label="Your recent games">
    <header>
      <h3>Recent games</h3>
      <div role="group" aria-label="Recent game format">
        {['All','1v1','Teams'].map(label=><button key={label} type="button"
          aria-pressed={label===filter} onClick={()=>setFilter(label)}>{label}</button>)}
      </div>
    </header>
    {!entries.length?<p>No {filter==='Teams'?'team':'1v1'} games yet.</p>:
    <div className={mixed?'five with-teams':'five'}>
      {entries.map(({game,rivalry,result,side},index)=>{
        const mates=sidePlayers(rivalry,side).filter(p=>p.id!==playerId);
        const opponents=sidePlayers(rivalry,otherSide(side));
        const score=gameScore(game);
        const date=gameDate(game.ended_at!), duration=clock(playingTime([game]));
        return <Link key={game.id} aria-description={index===0?"Latest game":undefined} aria-label={`${result==='W'?'Won':result==='L'?'Lost':'Drew'} ${score[side]}–${score[otherSide(side)]} vs ${opponents.map(o=>o.name).join(' & ')}${mates.length?' with '+mates.map(m=>m.name).join(' & '):''}`} to={'/game/'+game.id} title={date+' · '+duration}>
          {index===0&&<span className="recent-tag">Latest</span>}
          {mixed&&<span className="alongside">{mates.length?<>With {mates.map(m=>
            <span key={m.id}><PlayerJersey name={m.name} decorative/>{m.name}</span>)}</>:'Solo'}</span>}
          <span className="opp">
            {mixed&&<small>vs</small>}
            <span className="opponent-kits">{opponents.map(o=><PlayerJersey key={o.id} name={o.name} decorative/>)}</span>
            <span>{opponents.map(o=>o.name).join(' & ')}</span>
          </span>
          <strong><span data-result={result}>{result}</span>{score[side]}–{score[otherSide(side)]}</strong>
        </Link>
      })}
    </div>}
  </section>
}


export function HomePersonal({ weekStart, now, eloRows, weeklyGame, rank, activity, liveGames }: {
  weekStart: number; now: number; eloRows: EloRow[];
  weeklyGame?: ReturnType<typeof useWeeklyFeature>['best']; rank?: number; activity?: ReactNode; liveGames?: ReactNode;
}) {
  const { games, rivalries, players, training } = useStore();
  const selected = useProfile();
  const player = allPlayers(rivalries, players).find(p => matchesProfile(p, selected));
  const kit = usePlayerAppearance(player?.name ?? '');
  const career=useMemo(()=>player ? personalResults(games,rivalries,player.id,now):[],[games,rivalries,player?.id,now]);
  const seasonOne=now>=SEASON_ONE_START;
  const results=useMemo(()=>seasonOne ? career.filter(r=>Date.parse(r.game.ended_at!)>=SEASON_ONE_START) : career,[career,seasonOne]);
  const row=eloRows.find(row=>row.player.id===player?.id);
  // Only the opening week overlaps Season 0. Never count the reset itself as movement.
  const rating=seasonOne && weekStart<SEASON_ONE_START && row?.season0
    ? {...row,weekDelta:row.rating-row.season0.opening} : row;
  const book=useMemo(()=>formBook(results,player?.id??'',rating?.history??[],rating?.season0),[results,player?.id,rating]);
  if (!player) return <><section className="home-personal home-profile-prompt" aria-label="Your home">
    <UserRound size={26} aria-hidden="true"/>
    <div><h2>Your stats</h2><p>Select your player for your weekly record, milestones and rankings.</p></div>
    <button className="button secondary" onClick={openProfilePicker}>Choose your player <ArrowUpRight size={16}/></button>
  </section>{liveGames}</>;
  if(seasonOne && !results.length)return <section className="home-form-book" aria-label="Your home" style={{'--kit':kit.color} as CSSProperties}>
    <div className="sheet season-opener">
      <div className="opening-info">
        <Link className="opening-player" to="/profile">
          <PlayerJersey name={player.name} decorative/>
          <span>{player.name} <small>Season 1</small></span>
        </Link>
        {rating?.season0 && <Link className="opening-rating" to="/elo?mode=all">{rating.season0.opening} <small>Starting Elo <ArrowUpRight size={13}/></small></Link>}
      </div>
      <section className="opening-message" aria-label="Your recent trends">
        <h2>Ready for kickoff</h2>
        <p>Play your first game of Season 1 to see your trends and recent results.</p>
        <Link to={'/players/'+encodeURIComponent(player.id)+'/games'}>Game history <ArrowUpRight size={15}/></Link>
      </section>
      <OpeningTable/>
    </div>
    <ResumeTraining key={player.id} playerId={player.id}/>
    {liveGames}
    {activity}
  </section>;
  const weekly = results.filter(r => Date.parse(r.game.ended_at!) >= weekStart);
  // Career and weekly totals must use the same attribution rules as player passports,
  // including fractional credit for historic team goals without a saved lineup.
  const creditedGoals = (entries: typeof results) => Math.floor(entries.reduce((total, { game, rivalry, side }) =>
    total + game.goals.reduce((count, goal) =>
      count + (goal.actor_side === side && !goal.flags.includes('own_goal') ? goalCredit(goal, rivalry, player.id) : 0), 0), 0));
  const goals = creditedGoals(weekly);
  const careerGoals = creditedGoals(career);
  const next=(Math.floor(careerGoals/100)+1)*100;
  const latest=results[0];
  return <section className="home-form-book" aria-label="Your home" style={{'--kit':kit.color} as CSSProperties}>
    <WeekSummary practiceMs={trainingTime(training,player.id,seasonOne ? Math.max(weekStart,SEASON_ONE_START) : weekStart,Math.max(now,Date.now()))} player={player} weekly={weekly} goals={goals} rating={rating}/>
    <ResumeTraining key={'training-'+player.id} playerId={player.id}/>
    <div className="sheet" key={player.id}>
      <FormGuide id={player.id} book={book}/>
      <RecentForm results={results} playerId={player.id}/>
    </div>
    {liveGames}
    <div className="below">
      <div className="feature-side">
        <div className="career">
          <Link to="/profile" title={careerGoals+' recorded career goals'}><Star size={14}/><b>{next-careerGoals} {next-careerGoals===1?'goal':'goals'}</b> to {next.toLocaleString()}
            <span role="progressbar" aria-label={'Progress toward '+next+' career goals'} aria-valuemin={next-100} aria-valuemax={next} aria-valuenow={careerGoals}><i style={{width:careerGoals%100+'%'}}/></span>
          </Link>
          <Link to="/leaderboard?period=week&division=all">My ranks <ArrowUpRight size={14}/></Link>
        </div>
        {weeklyGame?<HomeMatch game={weeklyGame.game} rivalry={weeklyGame.rivalry} weekly={weeklyGame} rank={rank}/>:
          latest&&<HomeMatch game={latest.game} rivalry={latest.rivalry} result={latest.result}/>}
      </div>
      {activity}
    </div>
  </section>;
}

function OpeningTable(){
  return <svg className="opening-table" viewBox="0 0 320 158" aria-hidden="true">
    <g fill="none" stroke="currentColor" strokeWidth="1.5" opacity=".46">
      <rect x="10" y="10" width="300" height="138" rx="8"/>
      <path d="M160 10v138M10 42h49v74H10m300 0h-49V42h49M10 56H3v46h7m300 0h7V56h-7"/>
      <circle cx="160" cy="79" r="27"/>
    </g>
    {[3,2,3,5,5,3,2,3].map((count,i)=><g key={i} transform={'translate('+(31+i*37)+' 0)'}>
      <path d="M0 2v154" stroke="currentColor" strokeWidth="3" opacity=".5"/>
      {Array.from({length:count},(_,j)=><g key={j} transform={'translate(0 '+(79+(j-(count-1)/2)*(count===2?57:count===3?41:25))+')'}
        fill={[0,1,3,5].includes(i)?'var(--ink)':'#ae7328'}>
        <rect x="-7" y="-5" width="14" height="10" rx="2"/>
        <circle r="4" stroke="var(--panel)" strokeWidth="1.2"/>
      </g>)}
    </g>)}
    <circle cx="160" cy="81" r="7" fill="#4a260d" opacity=".22"/>
    <circle cx="160" cy="79" r="6.5" fill="#fffdf6" stroke="#93692d"/>
  </svg>
}
