import { useView } from '../components/views/Views';
import { Career } from '../components/views/Career';
import { ProfileRating } from '../components/ProfileRating';
import { ProfileHall, ProfileEfficiency } from '../components/ProfileInsights';
import { useMemo, useState, type CSSProperties } from 'react';
import { BackLink } from '../components/PageHistory';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Award, Pencil, UserRound } from 'lucide-react';
import { useStore } from '../lib/store';
import { openProfilePicker, useProfile } from '../lib/profile';
import { fullPlayerProfile } from '../lib/playerProfile';
import { playerDivision } from '../lib/divisions';
import { playerAppearance } from '../lib/playerAppearance';
import { playingTimeLabel } from '../lib/stats';
import { gameDate } from '../lib/time';
import { RUNG_LABELS } from '../lib/players';
import { TREND_RUNGS } from '../lib/personalTrends';
import { MASTERY, TIERS } from '../lib/mastery';
import { activeAvailability, useAvailabilityDate } from '../lib/playerAvailability';
import { PlayerAvailabilityInline } from '../components/PlayerAvailability';
import { PlayerJersey } from '../components/PlayerJersey';
import { GoalBall } from '../components/GoalBall';
import { HomeTrends } from '../components/HomeTrends';
import { ProfileMatchups, DivisionWinRing } from '../components/ProfileMatchups';
import { sidePlayers } from '../lib/participants';
import { Achievements } from '../components/Achievements';
import { MasteryBadges } from '../components/MasteryBadges';
import { ProfileArchrival, ProfileBestGames, ProfileRecentGames } from '../components/ProfileOverview';
import { TabUnderline } from '../components/TabUnderline';
import '../players.css';
import './player-profile.css';
import '../components/profile-matchups.css';
import '../components/profile-overview.css';

const tabs = ['Overview', 'Form', 'Matchups', 'Achievements'] as const;
const percent = (value:number, total:number) => total ? Math.round(value / total * 100) : 0;
export function PlayerProfile() {
  const { games, rivalries, players = [] } = useStore();
  const selected = useProfile(), { playerId } = useParams(), { pathname } = useLocation();
  const [params] = useSearchParams();
  const today = useAvailabilityDate();
  const [rivalPage,setRivalPage] = useState({key:'',page:0});
  const model = useMemo(() => fullPlayerProfile(games, rivalries, players, playerId ?? selected, Date.now()), [games, rivalries, players, playerId, selected, today]);
  const tab = tabs.find(value => value.toLowerCase() === params.get('tab')) ?? 'Overview';
  const {view,tabs:profileViews}=useView({career:'Career',classic:'Classic'});
  const career=view==='career';
  if (!model) return <section className="profile-page profile-no-player"><UserRound size={32}/><h1>{playerId ? 'Player not found' : 'My profile'}</h1><p>{playerId ? 'This player is no longer available.' : 'Choose your player to see your form, matchups and achievements.'}</p>{!playerId && <button className="button primary" onClick={openProfilePicker}>Choose player</button>}<Link to="/players">Browse players <ArrowUpRight size={15}/></Link></section>;
  const { player, passport: p, people, entries, solo, team, chemistry, division } = model;
  const page = Math.min(rivalPage.key===p.key?rivalPage.page:0,Math.max(0,Math.ceil(p.rivals.length/3)-1));
  const kit = playerAppearance(player), availability = activeAvailability(player.availability, today);
  const rate = p.wins + p.losses ? percent(p.wins, p.wins + p.losses) : null;
  const recentWin = entries.filter(e=>e.result==='W');
  const winMark = [1,5,10,25,50,75,100,...Array.from({length:Math.floor(p.wins/50)},(_,i)=>150+i*50)].reverse().find(n=>n<=recentWin.length);
  const milestone = winMark && recentWin[recentWin.length-winMark];
  const careerTarget = (Math.floor(p.goals / 100) + 1) * 100;
  const historyUrl = `/players/${encodeURIComponent(p.key)}/games`;
  const sectionUrl = (value:string) => `${pathname}?tab=${value.toLowerCase()}`;
  const nextMastery = MASTERY.map(badge => {
    const progress = p.mastery[badge.id], next = badge.thresholds.find(value => value > progress.count);
    return { badge, progress, next, ratio: next ? progress.count / next : 1 };
  }).filter(item => item.next).sort((a,b) => b.ratio - a.ratio).slice(0,3);
  return <section className="profile-page" style={{ '--profile-color': kit.color, '--passport-jersey': kit.color, '--passport-trim': kit.trim } as CSSProperties}>
    <div className="profile-breadcrumb">
      <BackLink className="profile-back" to="/players">Players</BackLink>
      {playerId && <><span>/</span><span>{p.name}</span></>}
      <div className="profile-actions">
        {!playerId && <Link to="/profile/manage"><Pencil size={13} aria-hidden="true"/>Manage profile</Link>}
        <Link to={`/compare?a=${encodeURIComponent(player.id)}`}>Compare <ArrowUpRight size={14}/></Link>
      </div>
    </div>
    <div className="profile-card">
    <header className="profile-hero">
      <div className="profile-portrait"><PlayerJersey name={p.name} appearance={kit} showHeadshot/></div>
      <div className="profile-identity"><span>Division {playerDivision(player) === 'd1' ? '1' : '2'}{kit.subtitle ? ` · ${kit.subtitle}` : ''}</span><h1>{p.name}</h1>{availability?.status === 'out' ? <PlayerAvailabilityInline draft={availability}/> : <p>{p.firstPlayed ? `At the table since ${gameDate(p.firstPlayed)}` : 'Ready for a first game'}</p>}</div>
      <div className="profile-hero-record"><strong>{p.wins}<small>W</small><span>–</span>{p.losses}<small>L</small></strong><span>{p.played} career games{p.draws ? ` · ${p.draws} drawn` : ''}</span></div>
      <ProfileRating playerId={player.id}/>
    </header>
    <dl className="profile-career-strip" aria-label="Career totals">
      <div><dt>Goals</dt><dd>{p.goals.toLocaleString()}</dd></div>
      <div><dt>Win rate</dt><dd>{rate === null ? '—' : `${rate}%`}</dd></div>
      <div><dt>Time played</dt><dd>{playingTimeLabel(p.playingMs)}</dd></div>
      <div><dt>Win streak</dt><dd>{p.currentStreak}</dd></div>
    </dl>
    </div>
    <nav className="profile-section-nav tab-underline-row" aria-label="Profile sections">{tabs.map(value => <Link to={sectionUrl(value)} key={value} aria-current={tab === value ? 'page' : undefined}>{value}</Link>)}<TabUnderline selection={tab}/></nav>
    {tab==='Overview'&&profileViews('Profile layouts')}
    {tab === 'Overview' && <div className="profile-overview-grid">
      {career&&<Career key={p.key} model={model}/>}
      <section className="profile-panel profile-playing"><header><h2>At the table</h2><span>All time</span></header><div className="profile-format-records">{[{label:'Playing solo', record:solo, together:false}, {label:'With a teammate', record:team, together:true}].map(({label, record:r, together}) => {
        return <div key={label}><h3>{label}</h3><strong>{r.wins}W–{r.losses}L</strong><span>{r.played} games{r.draws ? ` · ${r.draws} drawn` : ''}</span><div className="profile-record-track" aria-hidden="true"><i style={{ width: `${r.rate ?? 0}%` }}/></div><small>{r.rate === null ? 'No decided games yet' : `${r.rate}% wins`}</small><div className="profile-format-form" aria-label={`Recent ${label.toLowerCase()} results, latest first`}>{entries.filter(entry=>(entry.teammates.length>0)===together).slice(0,5).map(entry=><Link key={entry.game.id} to={`/game/${entry.game.id}`} data-result={entry.result} aria-label={`${entry.result==='W'?'Won':entry.result==='L'?'Lost':'Drew'} ${entry.own}–${entry.against} vs ${entry.opponent}`}>{entry.result}</Link>)}</div></div>;
      })}</div><ProfileArchrival model={model}/><Link className="profile-panel-link" to={historyUrl}>All games <ArrowUpRight size={15}/></Link></section>
      {!career&&<section className="profile-panel profile-milestone"><header><h2>Milestones</h2><Award size={19}/></header><div className="profile-milestone-hero"><div className="profile-next-goal"><strong>{careerTarget - p.goals}</strong><span>goals to <b>{careerTarget.toLocaleString()}</b><small>{p.goals.toLocaleString()} scored so far</small></span></div><div className="profile-record-track" role="progressbar" aria-label="Progress toward next 100 career goals" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.goals % 100}><i style={{width:`${p.goals % 100}%`}}/></div></div><ul className="profile-mastery-next">{nextMastery.map(({badge,progress,next}) => <li key={badge.id}><Link to={sectionUrl('Achievements')}><span>{badge.label}<small><em className="profile-next-tier" data-tier={TIERS[progress.earned.length]}>{TIERS[progress.earned.length]}</em> {progress.count} / {next}</small><span className="profile-mastery-meter" aria-hidden="true"><i style={{width:`${progress.count/next!*100}%`}}/></span></span><b>{next! - progress.count}<small> to go</small></b></Link></li>)}</ul>
        {milestone&&<Link className="profile-win-mark" to={'/game/'+milestone.game.id}>
          <Award size={22}/><span><b>{winMark===1?'First win':'Win no. '+winMark}</b>
          <small>{gameDate(milestone.game.ended_at!)} · {milestone.own}–{milestone.against} vs {milestone.opponent}</small></span>
          <ArrowUpRight size={15}/>
        </Link>}
      </section>}
      <ProfileRecentGames model={model} rivalries={rivalries}/>
      {!career&&<ProfileBestGames model={model} rivalries={rivalries}/>}
    </div>}
    {tab === 'Form' && <div className="profile-form-grid"><HomeTrends now={model.now} playerId={p.key} title="Recent form"/>
      <section className="profile-panel profile-scoring"><header><h2>Scoring style</h2><span>All time</span></header><div className="profile-rung-bars">{TREND_RUNGS.map(rung => <div key={rung}><span>{RUNG_LABELS[rung]}</span><strong>{p.rungs[rung].toLocaleString()}<small>{percent(p.rungs[rung],p.goals)}%</small></strong><div className="profile-record-track" aria-hidden="true"><i style={{width:`${percent(p.rungs[rung],p.goals)}%`}}/></div></div>)}</div><div className="profile-specials">{(['dunk','bank','combo','own_goal'] as const).map(type => <div key={type}><GoalBall flags={type === 'combo' ? ['dunk','bank'] : [type]} size={25}/><strong>{p.types[type]}</strong><span>{type === 'dunk' ? 'Dunks' : type === 'bank' ? 'Banks' : type === 'combo' ? 'Dunk + bank' : 'Own goals'}</span></div>)}</div><p className="profile-caption">Older team goals include shared credit.</p></section>
      <ProfileEfficiency model={model}/>
    </div>}
    {tab === 'Matchups' && <div className="profile-matchups-grid"><section className="profile-panel profile-divisions-card"><header><h2>Across divisions</h2><span>All-time 1v1</span></header><div className="profile-division-records">{[{label:'Against own division',wins:division?.ownWins??0,losses:division?.ownLosses??0},{label:'Against other division',wins:division?.wins??0,losses:division?.losses??0}].map(record=><div key={record.label}><span>{record.label}</span><strong>{record.wins}W–{record.losses}L</strong><DivisionWinRing wins={record.wins} losses={record.losses}/><small>{record.wins+record.losses ? `${record.wins+record.losses} decided games`:'No decided games'}</small></div>)}</div>{!!division?.draws && <p className="profile-caption">{division.draws} cross-division draws</p>}<Link className="profile-panel-link" to="/divisions">See both divisions <ArrowUpRight size={15}/></Link></section>
      <section className="profile-panel profile-rivalry-card"><header><h2>Rivalries</h2><span>{p.rivals.length} matchups</span></header>{p.rivals.length ? <><ul className="profile-rivalries">{p.rivals.slice(page*3,page*3+3).map(r => <li key={r.rivalry.id}><Link to={`/rivalry/${r.rivalry.id}`}><span className="profile-rivalry-kits" aria-hidden="true">{(['a','b'] as const).map((side,index)=><span key={side}>{index>0&&<i>vs</i>}{sidePlayers(r.rivalry,side).map(person=><PlayerJersey key={person.id} name={person.name} appearance={playerAppearance(person)} decorative/>)}</span>)}</span><span>{r.rivalry.player_a} vs {r.rivalry.player_b}<small>{r.played} {r.played===1?'game':'games'} · {playingTimeLabel(r.playingMs)} total</small></span><b>{r.wins}W–{r.losses}L</b><ArrowUpRight size={15}/></Link></li>)}</ul>{p.rivals.length>3&&<nav className="profile-pagination" aria-label="Rivalry pages"><button aria-label="Previous rivalries" disabled={page===0} onClick={()=>setRivalPage({key:p.key,page:page-1})}>←</button><span aria-live="polite">{page*3+1}–{Math.min(page*3+3,p.rivals.length)} of {p.rivals.length}</span><button aria-label="Next rivalries" disabled={(page+1)*3>=p.rivals.length} onClick={()=>setRivalPage({key:p.key,page:page+1})}>→</button></nav>}</> : <p className="profile-caption">Rivalries appear after a finished game.</p>}</section>
      <ProfileMatchups key={p.key} player={player} data={chemistry} entries={entries} rivalries={rivalries}/>
    </div>}
    {tab === 'Achievements' && <div className="profile-achievements">
      <Achievements key={p.key} cabinet={model} name={p.name} earned={p.achievements} history={p.achievementHistory} players={people}/>
      <ProfileHall model={model}/><section className="profile-panel profile-mastery-panel"><MasteryBadges key={p.key} progress={p.mastery}/></section></div>}
  </section>;
}
