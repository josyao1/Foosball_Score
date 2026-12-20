import { SEASON_ONE_START } from '../lib/seasons';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { trainingHistory, type TrainingSession } from '../lib/training';
import { allPlayers } from '../lib/participants';
import { TrainingDialog, TrainingRow } from './Training';
import { HistoryRow, gameHistory } from './RecentGames';
import { AchievementIcon } from './AchievementIcon';
import { recentAchievements } from '../lib/achievementFeed';
import { playerPassports } from '../lib/players';
import type { EloGame } from '../lib/elo';
import type { Game, Player, Rivalry } from '../lib/types';
import './home-activity.css';

export function HomeActivity({games,rivalries,now,impacts,ranks,training,players}:{
  training?:TrainingSession[];players?:Player[];ranks?:ReadonlyMap<string,number>;games:Game[];rivalries:Rivalry[];now:number;impacts:ReadonlyMap<string,EloGame>}) {
  const [sessionId,setSessionId]=useState('');
  const roster=useMemo(()=>allPlayers(rivalries,players),[rivalries,players]);
  const {entries,annotations}=useMemo(()=>{
    const parents=rivalries.filter(r=>!r.deleted_at), ids=new Set(parents.map(r=>r.id));
    const finished=games.filter(g=>!g.deleted_at && g.ended_at && Date.parse(g.ended_at)<=now && ids.has(g.rivalry_id));
    // Keep the career context for badge attribution, but show this season only.
    const recent=now<SEASON_ONE_START ? finished : finished.filter(g=>Date.parse(g.ended_at!)>=SEASON_ONE_START);
    const entries=gameHistory(recent,parents,ranks).slice(0,5);
    const unlocks=recentAchievements(playerPassports(finished,parents),now,Infinity);
    const annotations=new Map<string,ReactNode>();
    for(const {game} of entries) {
      const badges=unlocks.filter(entry=>entry.game.id===game.id).flatMap(entry=>entry.badges.map(badge=>({name:entry.name,key:entry.playerKey,badge})));
      if(badges.length) annotations.set(game.id,<>
        {badges.slice(0,2).map(({name,key,badge})=><span key={`${key}-${badge.id}`} className="home-unlock"><span style={{color:badge.color}} aria-hidden="true"><AchievementIcon id={badge.id}/></span><span>{name} · {badge.name}</span></span>)}
        {badges.length>2 && <span className="home-unlock-more">+{badges.length-2} more</span>}
      </>);
    }
    return {entries,annotations};
  },[games,rivalries,now,ranks]);
  const rows=useMemo(()=>{
    const sessions=trainingHistory(training,roster).filter(({session,at})=>
      session.ended_at && at<=now && (now<SEASON_ONE_START || at>=SEASON_ONE_START));
    return [...entries.map(entry=>({...entry,at:Date.parse(entry.game.ended_at!)})),...sessions]
      .sort((a,b)=>b.at-a.at).slice(0,5);
  },[entries,training,roster,now]);
  return <><section className="recent-results home-activity" aria-label="Around the table">
    <header><h2>Around the table</h2><Link className="recent-see-all" to="/games">See all <ChevronRight size={15} aria-hidden="true"/></Link></header>
    {rows.length ? <ol>{rows.map(entry=>'session' in entry
      ? <li key={entry.session.id}><TrainingRow showDate session={entry.session} players={entry.members} open={()=>setSessionId(entry.session.id)}/></li>
      : <HistoryRow key={entry.game.id} grouped={false} entry={entry} changes={impacts.get(entry.game.id)?.changes} note={annotations.get(entry.game.id)}/>
    )}</ol> : <p className="home-activity-empty">The table is quiet. Your next result goes here.</p>}
  </section>
    {sessionId && <TrainingDialog id={sessionId} players={roster} onClose={()=>setSessionId('')}/>}
  </>;
}
