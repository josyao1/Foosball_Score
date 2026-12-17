import { ELO_CALIBRATION } from './eloCalibration';
import { startingLineup, type Rosters } from './gameStart';
import { assignGoalPlayer } from './goalAssignment';
import { allPlayers, rosterKey, sidePlayers, validateRoster } from './participants';
import { score } from './stats';
import { RUNGS, type Data, type Game, type GoalFlag, type Player, type Rivalry, type Rung } from './types';
import { gameDate, gameTime } from './time';
import { pacificDay, pacificMidnight } from './weeklyFeature';

export type DraftGoal = { id:string; at:string; player:string; rung:Rung; flags:GoalFlag[] };
export type Backfill = { id:string; date:string; time:string; rosters:Rosters; goals:DraftGoal[] };
export const frozenThrough = Date.parse(ELO_CALIBRATION.cutoff);

const pacificTime = new Intl.DateTimeFormat('en-GB',{timeZone:'America/Los_Angeles',hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
export function kickoff(date:string,time:string) {
  const day = Date.parse(date+'T12:00Z');
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(day) || pacificDay(day)!==date ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error('Choose a valid date and Pacific start time.');
  const [h,m] = time.split(':').map(Number);
  const guess = pacificMidnight(date) + (60*h+m)*60000;
  // Pacific offset can change after midnight. Match wall time even on a DST change.
  const matches = [guess,guess-3600000,guess+3600000].filter(t=>pacificDay(t)===date&&pacificTime.format(t)===time);
  if (!matches.length) throw Error('That Pacific time is skipped by daylight saving. Choose another time.');
  return matches[0];
}

export function elapsed(value:string) {
  if (/^\d{1,6}$/.test(value.trim())) return Number(value)*1000;
  const parts = /^(\d{1,4}):([0-5]\d)$/.exec(value.trim());
  return parts ? (+parts[1]*60 + +parts[2])*1000 : NaN;
}

export function backfillRivalry(rosters:Rosters, players:Player[], rivalries:Rivalry[]) {
  const team = (ids:string[]) => ids.map(id=>{
    const player = players.find(p=>p.id===id);
    if (!player) throw Error('Choose an active player.');
    return player;
  });
  const a=team(rosters.Black), b=team(rosters.White);
  validateRoster(a,b);
  const key=rosterKey(a,b);
  const existing = rivalries.find(r=>!r.deleted_at && rosterKey(sidePlayers(r,'a'),sidePlayers(r,'b'))===key);
  // Preview without creating an empty rivalry if the user cancels.
  const label = (members:Player[]) => members.map(p=>p.name).join(' & ');
  return existing ?? {id:'',player_a:label(a),player_b:label(b),members:{a,b},created_at:''};
}

export function backfillGame(draft:Backfill, rivalry:Rivalry, now=Date.now()):Game {
  const start=kickoff(draft.date,draft.time);
  if (start>=now) throw Error('Start the game in the past.');
  let lineup=startingLineup(rivalry,draft.rosters);
  if (!draft.goals.length) throw Error('Add the goals before reviewing.');
  let last=0;
  const goals=draft.goals.map(({id,at,player,rung,flags},index)=>{
    const ms=elapsed(at);
    if (!Number.isFinite(ms) || ms<=last) throw Error(`Goal ${index+1} needs a later elapsed time in m:ss.`);
    last=ms;
    if (!player) throw Error(`Choose who hit goal ${index+1}.`);
    if (!RUNGS.includes(rung) || (flags.includes('own_goal') && flags.length>1)) throw Error(`Check the type of goal ${index+1}.`);
    const side=sidePlayers(rivalry,'a').some(p=>p.id===player)?'a':'b';
    const goal=assignGoalPlayer({id,elapsed_ms:ms,occurred_at:new Date(start+ms).toISOString(),actor_side:side,rung,flags,lineup},rivalry,side,player);
    lineup=goal.lineup!;
    return goal;
  });
  if (start+last>now) throw Error('The last goal is in the future. Check your start time and goal times.');
  if (start+last<=frozenThrough) throw Error('Elo is frozen through Dec 7, 2026 at 2:26:46 PM Pacific. Choose a game that finished later.');
  const result=score(goals);
  if(result.a===result.b) throw Error('A finished game needs a winner.');
  return {id:draft.id,rivalry_id:rivalry.id,started_at:new Date(start).toISOString(),ended_at:goals.at(-1)!.occurred_at,
    revision:0,lineup,goals};
}

export function backfillConflict(game:Game,rivalry:Rivalry,games:Game[],rivalries:Rivalry[]) {
  const ids = (r:Rivalry)=>[...sidePlayers(r,'a'),...sidePlayers(r,'b')].map(p=>p.id);
  const selected = new Set(ids(rivalry));
  const shared = new Set(rivalries.filter(r=>!r.deleted_at && ids(r).some(id=>selected.has(id))).map(r=>r.id));
  return games.find(g=>!g.deleted_at && (g.id===game.id || (shared.has(g.rivalry_id) &&
    Date.parse(g.started_at)<Date.parse(game.ended_at!) && (!g.ended_at || Date.parse(g.ended_at)>Date.parse(game.started_at)))));
}

export function prepareBackfill(draft:Backfill,data:Data) {
  const rivalry=backfillRivalry(draft.rosters,allPlayers(data.rivalries,data.players),data.rivalries);
  const game=backfillGame(draft,rivalry);
  const conflict=backfillConflict(game,rivalry,data.games,data.rivalries);
  if(conflict) throw Error(`A player already has a game at ${gameTime(conflict.started_at)} on ${gameDate(conflict.started_at)}. Check for a duplicate or adjust the time.`);
  return {game,rivalry};
}
