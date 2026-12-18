import { careerRecords } from './careerRecords';
import { gameHighlights } from './records';
import type { Tournament } from './tournaments';
import type { Game, Player, Rivalry } from './types';
import { goalPlayer, hasDistinctSides, sidePlayers } from './participants';
import { clock, playingTimeLabel, score, winner } from './stats';
import { lastDayOfWeek, leagueWeekKey, pacificDay } from './weeklyFeature';
import { featuredRecordGames, scorigamiRecords } from './scorigamiDiscoveries';
import type { OddityMatch, RecordChoice } from './scorigamiDiscoveries';

export type BookFormat = 'all' | 'singles' | 'teams';
export type BookChapter = 'matches' | 'scoring' | 'players' | 'league' | 'careers';
export interface BookCandidate {
  key: string; value: number; at: string; label: string; players: Player[];
  gameIds: string[]; context?: string; match?: OddityMatch;
}
export interface BookRecord {
  id: string; chapter: BookChapter; title: string; unit: 'count' | 'clock' | 'time' | 'seconds' | 'preciseSeconds' | 'rate';
  explanation: string; lower?: boolean; candidates: BookCandidate[];
  holders: BookCandidate[]; featured?: BookCandidate; setAt?: string; previous?: number;
}
const definitions: Omit<BookRecord, 'candidates' | 'holders'>[] = [
  {id:'winRate',chapter:'careers',title:'Highest career win rate',unit:'rate',explanation:'Current win percentage across at least 10 decided games in this format. Draws are excluded.'},
  {id:'pairStreak',chapter:'careers',title:'Longest doubles win streak',unit:'count',explanation:'Consecutive 2v2 wins with the same partner. A loss or draw together ends the streak.'},
  {id:'partners',chapter:'careers',title:'Most winning partners',unit:'count',explanation:'Different teammates a player has won with. Only the first win with each partner counts.'},
  {id:'upsetStreak',chapter:'careers',title:'Consecutive tournament upsets',unit:'count',explanation:'Consecutive series won against higher seeds in Elo-seeded singles tournaments. Byes and forfeits are skipped.'},
  {id:'quickest',chapter:'matches',title:'Quickest win',unit:'clock',lower:true,explanation:'A full first-to-10, win-by-two game. Time runs to the final goal; early finishes and zero-duration games are excluded.'},
  {id:'longest',chapter:'matches',title:'Longest game',unit:'clock',explanation:'Recorded playing time through the final goal, excluding pauses and any delay before finishing.'},
  {id:'highest',chapter:'matches',title:'Highest combined score',unit:'count',explanation:'Goals by both sides in one completed game.'},
  {id:'comeback',chapter:'matches',title:'Biggest winning comeback',unit:'count',explanation:'The largest deficit overcome by the eventual winner.'},
  {id:'leadChanges',chapter:'matches',title:'Most lead changes',unit:'count',explanation:'Changes of leader in one game. A tied score does not reset the previous leader.'},
  {id:'leastLead',chapter:'matches',title:'Least time leading in a win',unit:'preciseSeconds',lower:true,explanation:'Total time the winner spent ahead in a full game, through the final goal. Ties and pauses don’t count as time ahead.'},
  {id:'matchPoints',chapter:'matches',title:'Most match points saved',unit:'count',explanation:'Goals scored by one side while the opponent was one goal from winning, including opponents’ own goals.'},
  {id:'run',chapter:'scoring',title:'Biggest scoring run',unit:'count',explanation:'Consecutive goals for one side, including opponents’ own goals.'},
  {id:'triple',chapter:'scoring',title:'Fastest three goals',unit:'seconds',lower:true,explanation:'Time from the first to third goal for one side. Opponents may score in between.'},
  {id:'dunks',chapter:'scoring',title:'Dunks in a game',unit:'count',explanation:'Both sides combined. Includes dunk + bank goals; excludes own goals.'},
  {id:'banks',chapter:'scoring',title:'Banks in a game',unit:'count',explanation:'Both sides combined. Includes dunk + bank goals; excludes own goals.'},
  {id:'ownGoals',chapter:'scoring',title:'Own goals in a game',unit:'count',explanation:'Own goals committed by both sides combined.'},
  {id:'rung',chapter:'scoring',title:'Goals from one rung',unit:'count',explanation:'One side’s goals from a single rung, including teammates. Own goals excluded.'},
  {id:'specials',chapter:'scoring',title:'Special goals in a game',unit:'count',explanation:'Dunks, banks and own goals across both sides. Each goal counts once.'},
  {id:'playerWins',chapter:'players',title:'Most wins in a week',unit:'count',explanation:'Wins by a player in any Pacific week. Each teammate receives one win.'},
  {id:'playerGoals',chapter:'players',title:'Most goals in a week',unit:'count',explanation:'Personally attributed goals in a Pacific week. Own goals and older team goals without a known scorer are excluded.'},
  {id:'playerTime',chapter:'players',title:'Most time in a week',unit:'time',explanation:'A player’s recorded playing time in any Pacific week, through each game’s final goal.'},
  {id:'playerGames',chapter:'players',title:'Most games in a week',unit:'count',explanation:'Completed games played by one player in any Pacific week.'},
  {id:'opponents',chapter:'players',title:'Most opponents beaten in a week',unit:'count',explanation:'Distinct opposing players beaten in a Pacific week. Repeated wins over the same player count once.'},
  {id:'streak',chapter:'players',title:'Longest winning streak',unit:'count',explanation:'Consecutive wins in the selected match format. A loss or draw ends the streak.'},
  {id:'weekGames',chapter:'league',title:'Busiest week',unit:'count',explanation:'League games completed in one Pacific week.'},
  {id:'weekGoals',chapter:'league',title:'Most goals in a week',unit:'count',explanation:'All goals, including own goals, in games completed during one Pacific week.'},
  {id:'weekTime',chapter:'league',title:'Most table time in a week',unit:'time',explanation:'Recorded time through the final goal of each game in a Pacific week. Each game counts once.'},
  {id:'dayGames',chapter:'league',title:'Busiest day',unit:'count',explanation:'Games completed on one Pacific calendar day.'},
  {id:'dayGoals',chapter:'league',title:'Most goals in a day',unit:'count',explanation:'All goals in games completed on one Pacific calendar day.'},
  {id:'dayTime',chapter:'league',title:'Most table time in a day',unit:'time',explanation:'Recorded time through the final goal of each game completed on one Pacific calendar day.'},
  {id:'rivalry',chapter:'league',title:'Most-played rivalry',unit:'count',explanation:'Completed games between the same two rosters, regardless of which side they played on.'},
];

export function bookValue(record: Pick<BookRecord,'unit'>, value: number) {
  if(record.unit === 'preciseSeconds') return (value/1000).toFixed(3)+'s';
  if(record.unit === 'rate') return Number((value*100).toFixed(1))+'%';
  if(record.unit === 'seconds') return `${Math.round(value/100)/10}s`;
  return record.unit === 'time' ? playingTimeLabel(value) : record.unit === 'clock' ? clock(value) : value.toLocaleString();
}
export function bookPeriod(day: string, weekly = false) {
  const date = new Date(`${day}T12:00:00Z`);
  const fmt = (d: Date) => d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  if (!weekly) return fmt(date);
  const end = new Date(`${lastDayOfWeek(day)}T12:00:00Z`);
  return `${date.toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})}–${fmt(end)}`;
}

/** A read-only rebuild: edits/deletions automatically repair every record and its evidence. */
export function buildRecordBook(games: Game[], rivalries: Rivalry[], choices: RecordChoice[] = [], format: BookFormat = 'all', now = Date.now(), tournaments:Tournament[] = []): BookRecord[] {
  // A date is shared by many matches and by every participant that week.
  const labels = new Map<string,string>();
  function period(day:string, weekly:boolean) {
    const key = (weekly?'week:':'day:')+day;
    let label = labels.get(key);
    if (label===undefined) {
      label=bookPeriod(day,weekly);
      labels.set(key,label);
    }
    return label;
  }
  const parents = new Map(rivalries.filter(r => !r.deleted_at && hasDistinctSides(r)).map(r => [r.id,r]));
  const completed = games.filter(g => {
    const r=parents.get(g.rivalry_id), start=Date.parse(g.started_at), end=Date.parse(g.ended_at??'');
    if (!r || g.deleted_at || !Number.isFinite(start) || !Number.isFinite(end) || end<start || end>now) return false;
    const singles=sidePlayers(r,'a').length===1 && sidePlayers(r,'b').length===1;
    return (format==='all'||(format==='singles'?singles:!singles)) && g.goals.every(goal=>Number.isFinite(goal.elapsed_ms)&&goal.elapsed_ms>=0);
  }).sort((a,b)=>Date.parse(a.ended_at!)-Date.parse(b.ended_at!)||a.id.localeCompare(b.id));
  const entries = new Map(definitions.map(d => [d.id,[] as BookCandidate[]]));
  const add = (id:string,c:BookCandidate) => { if(c.value>0 || id==='triple' || id==='winRate' || id==='leastLead') entries.get(id)!.push(c); };
  const accumulated = new Map<string,BookCandidate>();
  const increase = (id:string,key:string,amount:number,game:Game,label:string,players:Player[]=[],context?:string) => {
    if(amount<=0)return;
    const slot=`${id}:${key}`,old=accumulated.get(slot);
    const c:BookCandidate={key,value:(old?.value??0)+amount,at:game.ended_at!,label,players,context,gameIds:[...(old?.gameIds??[]),game.id]};
    accumulated.set(slot,c);add(id,c);
  };
  const beaten = new Map<string,Set<string>>(), streaks = new Map<string,BookCandidate>();
  const legal=new Map<Game,ReturnType<typeof gameHighlights>>();
  for(const game of completed){
    const r=parents.get(game.rivalry_id)!,s=score(game.goals),w=winner(game);
    const all=[...sidePlayers(r,'a'),...sidePlayers(r,'b')];
    const name=`${r.player_a} vs ${r.player_b}`,at=game.ended_at!;
    const time=game.goals.reduce((n,g)=>Math.max(n,g.elapsed_ms),0);
    const candidate:BookCandidate={key:game.id,value:0,at,label:name,players:all,gameIds:[game.id],context:`${s.a}–${s.b}`};
    const high=Math.max(s.a,s.b),low=Math.min(s.a,s.b);
    if((high===10&&low<=8)||(high>10&&high-low===2)){
      const highlights=gameHighlights(game);
      legal.set(game,highlights);
      const lead=highlights.winningLead;
      if(lead){
        const players=sidePlayers(r,lead.side);
        const opponents=sidePlayers(r,lead.side==='a'?'b':'a');
        add('leastLead',{...candidate,value:lead.ms,players,label:players.map(p=>p.name).join(' & '),
          context:`vs ${opponents.map(p=>p.name).join(' & ')} · ${(lead.share*100).toFixed(1)}% of ${clock(time)}`});
      }
      if(time>0)add('quickest',{...candidate,value:time,players:sidePlayers(r,w!),label:sidePlayers(r,w!).map(p=>p.name).join(' & '),context:`${name} · ${s.a}–${s.b}`});
      // Oddities retain the same full-length eligibility as the original Scorigami page.
      for(const record of scorigamiRecords([game],legal)){
        const match=record.matches[0];if(!match)continue;
        const sides=match.run?[match.run.side]:match.moment?.side?[match.moment.side]:match.savedSides??match.holders.map(h=>h.side);
        const holders=[...new Set(sides)].flatMap(side=>sidePlayers(r,side));
        add(record.id,{...candidate,value:record.value,match,players:holders.length?holders:all,label:holders.length?holders.map(p=>p.name).join(' & '):name,context:`${s.a}–${s.b}${match.holders.length?` · ${[...new Set(match.holders.map(h=>h.rung))].join(' / ')}`:''}`});
      }
    }
    add('longest',{...candidate,value:time});add('highest',{...candidate,value:game.goals.length});
    const day=pacificDay(Date.parse(at)),week=leagueWeekKey(day);
    for(const [prefix,key,weekly] of [['week',week,true],['day',day,false]] as const){
      increase(`${prefix}Games`,key,1,game,period(key,weekly));
      increase(`${prefix}Goals`,key,game.goals.length,game,period(key,weekly));
      increase(`${prefix}Time`,key,time,game,period(key,weekly));
    }
    const roster=[sidePlayers(r,'a').map(p=>p.id).sort().join(','),sidePlayers(r,'b').map(p=>p.id).sort().join(',')].sort().join('|');
    increase('rivalry',roster,1,game,name,all);
    for(const side of ['a','b'] as const)for(const p of sidePlayers(r,side)){
      const key=`${p.id}:${week}`,context=period(week,true);
      increase('playerGames',key,1,game,p.name,[p],context);
      increase('playerTime',key,time,game,p.name,[p],context);
      increase('playerGoals',key,game.goals.filter(g=>!g.flags.includes('own_goal')&&goalPlayer(g,r)===p.id).length,game,p.name,[p],context);
      if(w===side){
        increase('playerWins',key,1,game,p.name,[p],context);
        const opponents=beaten.get(key)??new Set<string>(),before=opponents.size;
        sidePlayers(r,side==='a'?'b':'a').forEach(op=>opponents.add(op.id));beaten.set(key,opponents);
        increase('opponents',key,opponents.size-before,game,p.name,[p],context);
        const old=streaks.get(p.id),c:BookCandidate={key:old?.key??`${p.id}:${game.id}`,value:(old?.value??0)+1,at,label:p.name,players:[p],gameIds:[...(old?.gameIds??[]),game.id]};
        streaks.set(p.id,c);add('streak',c);
      }else streaks.delete(p.id);
    }
  }
  careerRecords(completed,parents,tournaments,format,add);
  const featured=featuredRecordGames(scorigamiRecords([...legal.keys()],legal),choices);
  return definitions.map(d=>{
    const snapshots=entries.get(d.id)!;
    const latest=new Map<string,BookCandidate>();
    snapshots.forEach(c=>latest.set(c.key,c));
    const candidates=[...latest.values()].sort((a,b)=>(d.lower?a.value-b.value:b.value-a.value)||Date.parse(a.at)-Date.parse(b.at)||a.key.localeCompare(b.key));
    const value=candidates[0]?.value,holders=candidates.filter(c=>c.value===value);
    const attained=snapshots.find(c=>c.value===value);
    const prior=attained && d.unit!=='rate'?snapshots.filter(c=>Date.parse(c.at)<Date.parse(attained.at)&&(d.lower?c.value>attained.value:c.value<attained.value)):[];
    const previous=prior.length?(d.lower?Math.min(...prior.map(c=>c.value)):Math.max(...prior.map(c=>c.value))):undefined;
    const chosen=featured[d.id as keyof typeof featured];
    return {...d,candidates,holders,featured:holders.find(c=>c.gameIds.length===1&&c.gameIds[0]===chosen?.game.id)??holders[0],setAt:attained?.at,previous};
  });
}
