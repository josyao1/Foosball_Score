import {memo,useCallback,useId,useMemo,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {useGoalWindow} from './useGoalWindow';
import {ArrowUpRight,ChevronDown,ChevronUp} from 'lucide-react';
import {leagueGoalWall} from '../lib/leagueGoalWall';
import {playerAppearance} from '../lib/playerAppearance';
import {gameDate,gameTime} from '../lib/time';
import type {Game,Player,Rivalry,GoalFlag} from '../lib/types';
import {GoalBall,goalKind,GOAL_LABELS} from './GoalBall';
import {PlayerJersey} from './PlayerJersey';
import {Dialog} from './Dialog';
import './league-goal-wall.css';

type Entry=ReturnType<typeof leagueGoalWall>[number];
const kinds:{key:ReturnType<typeof goalKind>;flags:GoalFlag[]}[]=[{key:'regular',flags:[]},{key:'dunk',flags:['dunk']},{key:'bank',flags:['bank']},{key:'combo',flags:['dunk','bank']},{key:'own',flags:['own_goal']}];
const GoalToken=memo(function GoalToken({entry,index,prefix,jerseyId,active,onChoose,onFocus,total}:{entry:Entry;total:number;index:number;prefix:string;jerseyId?:string;active:boolean;onChoose:(index:number)=>void;onFocus:(index:number)=>void}) {
  const label=`Goal ${index+1}: ${entry.player?.name??'Scorer not recorded'} · ${GOAL_LABELS[goalKind(entry.goal.flags)]} · ${entry.goal.rung}`;
  return <li aria-posinset={index+1} aria-setsize={total}><button type="button" data-index={index} tabIndex={active?0:-1} onFocus={()=>onFocus(index)} onClick={()=>onChoose(index)} aria-label={label} title={label}>
    <svg viewBox="0 0 32 32" aria-hidden="true"><use href={`#${prefix}-ball-${goalKind(entry.goal.flags)}`}/><circle cx="16" cy="16" r="8.5" className="league-wall-jersey-backing"/>{jerseyId?<use href={`#${jerseyId}`} x="8" y="7" width="16" height="18"/>:<text x="16" y="20" textAnchor="middle" className="league-wall-unknown">?</text>}</svg>
  </button></li>;
});

export const LeagueGoalWall=memo(function LeagueGoalWall({games,rivalries,players}:{games:Game[];rivalries:Rivalry[];players:Player[]}) {
  const prefix=useId(),entries=useMemo(()=>leagueGoalWall(games,rivalries,players),[games,rivalries,players]);
  const people=useMemo(()=>[...new Map(entries.filter(e=>e.player).map(e=>[e.player!.id,e.player!])).values()],[entries]);
  const jerseyIds=useMemo(()=>new Map(people.map((p,i)=>[p.id,`${prefix}-jersey-${i}`])),[people,prefix]);
  const [selected,setSelected]=useState<number|null>(null);
  const wall=useGoalWindow(entries.length);
  const toggle=useRef<HTMLButtonElement>(null);
  const choose=useCallback((index:number)=>setSelected(index),[]);
  const detail=selected===null?null:entries[selected];
  return <section className="league-goal-wall" aria-labelledby={`${prefix}-title`}>
    <header>
      <h2 id={`${prefix}-title`}>Every goal</h2>
      <span>{entries.length.toLocaleString()} goals</span>
      {wall.open && <button type="button" className="league-wall-toggle"
        aria-expanded="true" aria-controls={`${prefix}-list`} onClick={()=>{
          wall.setExpanded(false);
          toggle.current?.focus({preventScroll:true});
        }}>
        Show fewer <ChevronUp size={15}/>
      </button>}
    </header>
    <svg className="league-wall-definitions" aria-hidden="true" width="0" height="0"><defs>
      {kinds.map(kind=><symbol key={kind.key} id={`${prefix}-ball-${kind.key}`} viewBox="0 0 32 32"><GoalBall flags={kind.flags} size={32}/></symbol>)}
      {people.map(person=>{const kit=playerAppearance(person);return <symbol key={person.id} id={jerseyIds.get(person.id)} viewBox="0 0 100 108"><path fill={kit.color} stroke={kit.trim} strokeWidth="3" strokeLinejoin="round" d="M33 8L20 14 4 36 20 48 27 39 24 98Q50 104 76 98L73 39 80 48 96 36 80 14 67 8Q50 17 33 8Z"/><path d="M34 9Q50 32 66 9M8 32L22 42M78 42L92 32" fill="none" stroke={kit.trim} strokeWidth="4"/><text x="50" y="64" textAnchor="middle" fill={kit.lettering} fontSize={kit.letters.length>3?15:18} fontFamily="Arial,sans-serif" fontWeight="700">{kit.letters}</text></symbol>;})}
    </defs></svg>
    <p id={`${prefix}-help`} className="league-wall-sr">Goals run newest to oldest. Use arrow keys to move between balls and Enter to inspect a goal. A question mark means the scorer was not recorded.</p>
    <ol ref={wall.list} id={`${prefix}-list`} style={wall.padding} className="league-ball-wall" aria-label="Goals, newest first" aria-describedby={`${prefix}-help`} onKeyDown={event=>{
      const button=(event.target as HTMLElement).closest<HTMLButtonElement>('button[data-index]');if(!button)return;
      const current=Number(button.dataset.index),columns=wall.columns;
      const next=event.key==='ArrowRight'?current+1:event.key==='ArrowLeft'?current-1:event.key==='ArrowDown'?current+columns:event.key==='ArrowUp'?current-columns:event.key==='Home'?0:event.key==='End'?wall.limit-1:null;
      if(next===null)return;
      event.preventDefault();
      wall.move(next);
    }}>
      {entries.slice(wall.start,wall.end).map((entry,offset)=>{
        const index=wall.start+offset;
        return <GoalToken key={`${entry.game.id}:${entry.goal.id}`} entry={entry} index={index} total={wall.limit}
          prefix={prefix} jerseyId={entry.player?jerseyIds.get(entry.player.id):undefined}
          active={index===wall.active} onChoose={choose} onFocus={wall.setFocused}/>;
      })}
    </ol>
    {wall.canExpand && <button type="button" ref={toggle} className="league-wall-return"
      aria-expanded={wall.open} aria-controls={`${prefix}-list`} onClick={event=>{
        if(!wall.open && event.detail===0) wall.move(0);
        wall.setExpanded(!wall.open);
      }}>
      {wall.open ? <>Back to preview <ChevronUp size={15}/></> : <>Show all <ChevronDown size={15}/></>}
    </button>}
    {detail&&<Dialog title={`Goal ${selected!+1}`} onClose={()=>setSelected(null)} closeOnBackdrop className="league-wall-dialog"><div className="league-wall-detail-token"><GoalBall flags={detail.goal.flags} size={92}/>{detail.player?<PlayerJersey name={detail.player.name} appearance={playerAppearance(detail.player)} decorative/>:<span>?</span>}</div><h3>{detail.player?.name??'Scorer not recorded'}</h3><p>{GOAL_LABELS[goalKind(detail.goal.flags)]} · {detail.goal.rung.charAt(0).toUpperCase()+detail.goal.rung.slice(1)}</p>{!detail.player&&<p>Team: {detail.team}</p>}<p>{gameDate(new Date(detail.time).toISOString())} · {gameTime(new Date(detail.time).toISOString())}</p><Link className="league-wall-game" to={`/game/${detail.game.id}`}>View game <ArrowUpRight size={15}/></Link></Dialog>}
  </section>;
});
