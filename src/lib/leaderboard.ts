import { trainingTime, type TrainingSession } from './training';
import { allPlayers, goalPlayer, hasDistinctSides, sidePlayers } from './participants';
import { playerPassports } from './players';
import { gameHighlights } from './records';
import { creditedSide, matchPointSide, playingTimeLabel, winner } from './stats';
import { RUNGS, otherSide } from './types';
import type { Game, Player, Rivalry, Rung } from './types';
import { playerDivision, type DivisionFilter } from './divisions';
import { SEASON_ONE_START } from './seasons';
import { leagueWeek, pacificDay, pacificMidnight } from './weeklyFeature';

export const LEADER_GROUPS = ['Goals', 'Games', 'Specials', 'Achievements'] as const;
export type LeaderGroup = typeof LEADER_GROUPS[number];
export type LeaderPeriod = 'all' | 'month' | 'week';
export type BoardPeriod = LeaderPeriod | 'season0' | 'season1';
export const boardEnd = (period: BoardPeriod, now: number) =>
  period === 'season0' ? Math.min(now, SEASON_ONE_START - 1) : now;

export const leaderPeriodStart = (period:LeaderPeriod, now:number) => period==='all' ? -Infinity
  : period==='week' ? leagueWeek(now).start
  : pacificMidnight(pacificDay(now).slice(0,7)+'-01');
export const LEADER_METRICS = [
  {id:'goals', group:'Goals', label:'Total goals', note:'Personally scored goals. Own goals and older team goals without a recorded scorer are excluded.'},
  {id:'attacker', group:'Goals', label:'Attacker goals', note:'Personally scored from the attacker rung.'},
  {id:'middle', group:'Goals', label:'Middle goals', note:'Personally scored from the middle rung.'},
  {id:'defender', group:'Goals', label:'Defender goals', note:'Personally scored from the defender rung.'},
  {id:'goalie', group:'Goals', label:'Goalie goals', note:'Personally scored from the goalie rung.'},
  {id:'goalsPerMinute', group:'Goals', label:'Goals per minute', note:'Personal goals divided by total active minutes in games played alone, including the solo side of 1v2. All teammate games are excluded from both goals and time. Time runs through the final goal and excludes pauses. Own goals and games without positive recorded time are excluded. Rates are rounded to two decimals; equal rates share a rank.'},
  {id:'wins', group:'Games', label:'Solo wins', note:'Wins while playing alone, including 1v1 and the solo side of 1v2.'},
  {id:'games', group:'Games', label:'Team wins', note:'Wins while playing with a teammate, including 2v2 and the team side of 2v1. Both teammates receive a win.'},
  {id:'losses', group:'Games', label:'Losses', note:'Losses across solo and team games. Both players on a losing team receive a loss. Draws are excluded.'},
  {id:'time', group:'Games', label:'Time at the table', note:'Time in completed games and training sessions, excluding pauses.'},
  {id:'comebacks', group:'Games', label:'Comeback wins', note:'Wins after trailing by at least three goals. Both teammates receive credit.'},
  {id:'saves', group:'Games', label:'Match points saved', note:'Personally scored while the opponent was one goal from winning. Gifted own goals are excluded.'},
  {id:'dunks', group:'Specials', label:'Dunks', note:'Personally scored dunks, including dunk + bank goals.'},
  {id:'banks', group:'Specials', label:'Banks', note:'Personally scored banks, including dunk + bank goals.'},
  {id:'ownGoals', group:'Specials', label:'Own goals', note:'Own goals charged to the player who scored them, not the opponent who received the point. Unknown team scorers are excluded.'},
  {id:'dunkedOn', group:'Specials', label:'Dunked on', note:'Dunks conceded. A solo opponent gets the count. Against a pair, attacker and middle dunks count against defense, and defender and goalie dunks count against attack. Goals without the opposing pair’s positions are skipped.'},
  {id:'bankedOn', group:'Specials', label:'Banked on', note:'Bank shots conceded in 1v1 and 2v2. In doubles, attacker and middle banks count against defense. Defender and goalie banks count against attack. Banks without recorded opposing positions are skipped in doubles.'},
  {id:'intimidation', group:'Specials', label:'Own goals benefited from', note:'Points gained from opposing own goals in 1v1 and 2v2. Both teammates get one credit per own goal in doubles.'},
  {id:'heartbreaks', group:'Achievements', label:'Heartbreaks', note:'Losses after holding match point in 1v1 or 2v2. Each player on the losing side gets one per game.'},
  {id:'escapeArtist', group:'Achievements', label:'Escape artist', note:'Wins after facing match point in 1v1 or 2v2. Each player on the winning side gets one per game.'},
  {id:'overtimeWins', group:'Achievements', label:'Overtime wins', note:'Wins in games that reached 9–9 in 1v1 or 2v2. Both winning teammates get credit in doubles.'},
  {id:'awards', group:'Achievements', label:'Achievements', note:'Game awards earned. Earning the same award in different games counts again; mastery tiers are separate.'},
  {id:'wholeTable', group:'Achievements', label:'Whole-table games', note:'Games with at least one personally scored goal from every rung.'},
  {id:'mastery', group:'Achievements', label:'Mastery tiers earned', note:'Career tier steps first earned during this period. Changing the period never resets career progress.'},
] as const satisfies readonly {id:string;group:LeaderGroup;label:string;note:string}[];
export type LeaderMetric = typeof LEADER_METRICS[number]['id'];
export interface LeaderRow { player:Player; value:number; rank:number }
export type Leaderboards = Record<LeaderMetric, LeaderRow[]>;
export const leaderValue = (metric:LeaderMetric, value:number) => metric === 'time' ? playingTimeLabel(value) : metric === 'goalsPerMinute' ? value.toFixed(2) : value.toLocaleString();

/** Divisions select players, not opponents: retain their full game histories. */
export function filterLeaderboards(boards:Leaderboards, division:DivisionFilter, qualified?:ReadonlySet<string>, asOf=Date.now()):Leaderboards {
  if(division==='all')return boards;
  return Object.fromEntries(LEADER_METRICS.map(metric=>{
    const rows=boards[metric.id].filter(row=>playerDivision(row.player,asOf)===division&&(!qualified||qualified.has(row.player.id))).map(row=>({...row}));
    rows.forEach((row,i)=>{row.rank=i>0 && row.value===rows[i-1].value ? rows[i-1].rank : i+1;});
    return [metric.id,rows];
  })) as Leaderboards;
}

export function buildLeaderboards(games:Game[], rivalries:Rivalry[], registry:Player[], period:BoardPeriod, asOf:number, training?:TrainingSession[]):Leaderboards {
  const now = boardEnd(period, asOf);
  const activeRivalries = rivalries.filter(r=>!r.deleted_at && hasDistinctSides(r));
  const byRivalry = new Map(activeRivalries.map(r=>[r.id,r]));
  const completed = games.filter(g=>!g.deleted_at && g.ended_at && Date.parse(g.ended_at)<=now && byRivalry.has(g.rivalry_id));
  const cutoff = period === 'season1' ? SEASON_ONE_START : period === 'season0' ? -Infinity : leaderPeriodStart(period,now);
  const inPeriod = (g:Game) => Date.parse(g.ended_at!)>=cutoff;
  const people = allPlayers(activeRivalries,registry);
  const values = new Map(people.map(player=>[player.id,Object.fromEntries(LEADER_METRICS.map(m=>[m.id,0])) as Record<LeaderMetric,number>]));
  for (const [id,v] of values) v.time=trainingTime(training,id,cutoff,now);
  const efficiency = new Map(people.map(player => [player.id, { goals: 0, ms: 0 }]));
  for(const game of completed.filter(inPeriod)) {
    const rivalry=byRivalry.get(game.rivalry_id)!;
    const h=gameHighlights(game), win=winner(game);
    const equalSides = sidePlayers(rivalry, 'a').length === sidePlayers(rivalry, 'b').length;
    const scores={a:0,b:0};
    const rungs=new Map<string,Set<Rung>>();
    for(const side of ['a','b'] as const) for(const player of sidePlayers(rivalry,side)) {
      const v=values.get(player.id)!;
      const solo=sidePlayers(rivalry,side).length===1;
      v.time+=h.totalMs;
      if(win===side){if(solo)v.wins++;else v.games++;if(h.largestDeficit[side]>=3)v.comebacks++;}
      else if(win)v.losses++;
      if (equalSides && win) {
        if (win === side) {
          if (h.hadMatchPoint[otherSide(side)]) v.escapeArtist++;
          if (h.reachedDeuce) v.overtimeWins++;
        } else if (h.hadMatchPoint[side]) {
          v.heartbreaks++;
        }
      }
    }
    // Solo-side games only: never use fractional or historical team attribution.
    // Weight by total active time, including solo games with zero personal goals.
    if(Number.isFinite(h.totalMs) && h.totalMs>0) for(const side of ['a','b'] as const) {
      const members=sidePlayers(rivalry,side);
      if(members.length!==1)continue;
      const tally=efficiency.get(members[0].id)!;
      tally.ms+=h.totalMs;
      tally.goals+=h.goals.filter(g=>g.actor_side===side && !g.flags.includes('own_goal')).length;
    }
    for(const goal of h.goals) {
      const ownGoal=goal.flags.includes('own_goal');
      const id=goalPlayer(goal,rivalry);
      // Validate historical lineup IDs against the scorer's actual side.
      const v=id && sidePlayers(rivalry,goal.actor_side).some(p=>p.id===id) ? values.get(id) : undefined;
      const dunk = goal.flags.includes('dunk');
      const bank = goal.flags.includes('bank');
      if (ownGoal) {
        if (v) v.ownGoals++;
        if (equalSides) {
          for (const player of sidePlayers(rivalry, creditedSide(goal))) {
            values.get(player.id)!.intimidation++;
          }
        }
      } else if (dunk || (bank && equalSides)) {
        const opponent = otherSide(goal.actor_side);
        const members = sidePlayers(rivalry, opponent);
        const positions = goal.lineup?.[opponent];
        const slot = goal.rung === 'goalie' || goal.rung === 'defender' ? 'attack' : 'defense';
        const target = members.length === 1 ? members[0] : members.find(player => player.id === positions?.[slot]);
        if (target) {
          const conceded = values.get(target.id)!;
          if (dunk) conceded.dunkedOn++;
          if (bank && equalSides) conceded.bankedOn++;
        }
      }
      if(v && id && !ownGoal) {
        v.goals++;v[goal.rung]++;
        if(dunk)v.dunks++;
        if(bank)v.banks++;
        if(matchPointSide(scores)===otherSide(goal.actor_side))v.saves++;
        if(!rungs.has(id))rungs.set(id,new Set());
        rungs.get(id)!.add(goal.rung);
      }
      scores[creditedSide(goal)]++;
    }
    for(const [id,scored] of rungs)if(scored.size===RUNGS.length)values.get(id)!.wholeTable++;
  }
  for(const [id,tally] of efficiency) {
    values.get(id)!.goalsPerMinute=tally.ms>0 ? Math.round(tally.goals*60000/tally.ms*100)/100 : 0;
  }
  // Build career histories before applying a time window, preserving existing award rules.
  for(const passport of playerPassports(completed,activeRivalries,registry)) {
    const v=values.get(passport.key)!;
    v.awards=Object.values(passport.achievementHistory).reduce((n,history)=>n+history.filter(inPeriod).length,0);
    v.mastery=Object.values(passport.mastery).reduce((n,progress)=>n+progress.earned.filter(inPeriod).length,0);
  }
  return Object.fromEntries(LEADER_METRICS.map(metric=>{
    const rows=people.map(player=>({player,value:values.get(player.id)![metric.id],rank:0}))
      .sort((a,b)=>b.value-a.value || a.player.name.localeCompare(b.player.name) || a.player.id.localeCompare(b.player.id));
    rows.forEach((row,i)=>{row.rank=i>0 && row.value===rows[i-1].value ? rows[i-1].rank : i+1;});
    return [metric.id,rows];
  })) as Leaderboards;
}
