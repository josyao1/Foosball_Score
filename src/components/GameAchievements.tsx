import { gameMilestones, type GameMilestone } from '../lib/goalMilestones';
import type { ReactNode } from 'react';
import { createContext, useContext, useMemo, useState } from 'react';
import { Award } from 'lucide-react';
import { ACHIEVEMENTS, gameAchievementsByPlayer, streakAchievementPlayers, lunchBreakPlayers } from '../lib/achievements';
import { playerName } from '../lib/types';
import type { Game, Rivalry, Side } from '../lib/types';
import { AchievementIcon, AchievementMedal } from './AchievementIcon';
import { Dialog } from './Dialog';

const MilestoneContext=createContext(new Map<string,GameMilestone[]>());
export function useGameMilestones(gameId:string){return useContext(MilestoneContext).get(gameId)??[];}
const StreakContext=createContext<ReturnType<typeof streakAchievementPlayers>>(new Map());
const LunchContext=createContext<ReturnType<typeof lunchBreakPlayers>>(new Map());
export function GameAchievementProvider({games,rivalries,children}:{games:Game[];rivalries:Rivalry[];children:ReactNode}){
  const milestones=useMemo(()=>gameMilestones(games,rivalries),[games,rivalries]);
  const streaks=useMemo(()=>streakAchievementPlayers(games,rivalries),[games,rivalries]);
  const lunches=useMemo(()=>lunchBreakPlayers(games,rivalries),[games,rivalries]);
  return <MilestoneContext.Provider value={milestones}><StreakContext.Provider value={streaks}><LunchContext.Provider value={lunches}>{children}</LunchContext.Provider></StreakContext.Provider></MilestoneContext.Provider>;
}
export function gameAwards(game:Game,rivalry:Rivalry,streakSides:Side[]=[],streakPeople:{side:Side;name:string}[]=[]){
  if(!game.ended_at)return [];
  const recipients=gameAchievementsByPlayer(game,rivalry);
  return (['a','b'] as const).flatMap(side=>{
    const team=recipients.filter(person=>person.side===side);
    const ids=new Set(team.flatMap(person=>person.ids));
    if(streakSides.includes(side))ids.add('streak');
    return [...ids].map(id=>{
      const names=id==='streak'
        ?streakPeople.filter(p=>p.side===side).map(p=>p.name)
        :team.filter(p=>p.ids.includes(id)).map(p=>p.player.name);
      return {side,name:names.join(' and ')||playerName(rivalry,side),badge:ACHIEVEMENTS.find(b=>b.id===id)!};
    });
  });
}
export function useGameAwards(game:Game,rivalry:Rivalry){
  const streaks=useContext(StreakContext);
  const lunches=useContext(LunchContext);
  return useMemo(()=>[...gameAwards(game,rivalry,[...new Set(streaks.get(game.id)?.map(p=>p.side))],streaks.get(game.id)),...(['a','b'] as const).flatMap(side=>{const people=lunches.get(game.id)?.filter(p=>p.side===side)??[];return people.length?[{side,name:people.map(p=>p.name).join(' and '),badge:ACHIEVEMENTS.find(b=>b.id==='lunchBreak')!}]:[];})],[game,rivalry,streaks,lunches]);
}
export function GameAchievementMarker({game,rivalry,fallback=null}:{game:Game;rivalry:Rivalry;fallback?:ReactNode}){
  const awards=useGameAwards(game,rivalry);
  if(!awards.length)return fallback;
  const label=awards.map(a=>`${a.name}: ${a.badge.name}`).join('; ');
  return <span className="game-achievement-marker" role="img" aria-label={`Achievements — ${label}`} title={label}><Award size={14} aria-hidden="true"/></span>;
}
export function GameAchievementTags({awards}:{awards:ReturnType<typeof gameAwards>}){
  const [selected,setSelected]=useState<string|null>(null);
  const active=awards.find(a=>`${a.side}-${a.badge.id}`===selected);
  return <>
    {awards.map(a=><button type="button" key={`${a.side}-${a.badge.id}`} className="game-highlight-tag game-achievement-tag" aria-label={`${a.name}: ${a.badge.name}. Achievement details`} onClick={()=>setSelected(`${a.side}-${a.badge.id}`)}><AchievementIcon id={a.badge.id}/><span>{a.name}</span><strong>{a.badge.name}</strong></button>)}
    {active && <Dialog className="achievement-dialog" title={active.badge.name} onClose={()=>setSelected(null)} closeOnBackdrop>
      <div className="game-achievement-description achievement-presentation">
        <AchievementMedal id={active.badge.id}/>
        <strong>{active.name}</strong><p>{active.badge.requirement}</p><small>Achieved in this game</small>
      </div>
    </Dialog>}
  </>;
}
