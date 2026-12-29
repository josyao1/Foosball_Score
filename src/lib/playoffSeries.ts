import { freshGame, liveMatch } from './gameStart';
import { rosterKey, sidePlayers } from './participants';
import { promotionDraw, isPlayoff } from './promotion';
import { bracket, ticket, type Tournament } from './tournaments';
import { initializeTournamentSlack } from './useGameSlackChoice';
import { SEASON_ONE_START } from './seasonDates';
import type { Game, Player, Rivalry } from './types';

type League = {
  players?: Player[]; playoff?: Tournament; rivalries: Rivalry[]; games: Game[]; allGames?: Game[];
};
type Scorer = League & {
  createTeamRivalry:(a:string[],b:string[])=>Promise<Rivalry>;
  saveGame:(game:Game)=>Promise<Game>;
  saveTournament:(t:Tournament)=>Promise<unknown>;
};

export function playoffState(store:League, finishing?:Game) {
  const draw=store.playoff ?? promotionDraw(store.players??[]);
  if(!draw || draw.deleted_at || draw.cancelled)return;
  const games=(store.allGames??store.games).filter(g=>isPlayoff(g)&&g.id!==finishing?.id);
  if(finishing)games.push(finishing);
  try {
    const series=bracket(draw,games).matches[0];
    const live=series.games.find(g=>!g.ended_at);
    const winner=draw.entries.find(p=>p.id===series.winner);
    return {draw,series,live,winner,next:live?.tournament?.number??series.games.length+1};
  } catch { return; } // Incomplete snapshots must not offer a new kickoff.
}

export async function startPlayoffGame(store:Scorer, number:number, finishing?:Game) {
  const state=playoffState(store,finishing);
  if(!state || state.winner || number!==state.next)throw Error('The series changed. Check the playoff page.');
  if(state.live)return {game:state.live,created:false};
  if(Date.now()>=SEASON_ONE_START)throw Error('The playoff has closed.');
  const {draw,series}=state;
  const [a,b]=draw.entries;
  const key=rosterKey([a],[b]);
  const rivalry=store.rivalries.find(r=>!r.deleted_at && rosterKey(sidePlayers(r,'a'),sidePlayers(r,'b'))===key)
    ?? await store.createTeamRivalry([a.id],[b.id]);
  if(liveMatch(store.allGames??store.games,rivalry.id,finishing?.id))
    throw Error('Finish the existing Aiden vs Frank game first.');
  if(!store.playoff)await store.saveTournament(draw);
  const game=await store.saveGame({...freshGame(rivalry),tournament:ticket(draw,series,rivalry)});
  initializeTournamentSlack(game.id,draw.id);
  return {game,created:true};
}
