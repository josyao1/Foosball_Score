import { sideId } from './doubles';
import type { Data, Game } from './types';
import { sidePlayers } from './participants';
import { gameScore } from './stats';
import { bracket, ticket, type Ticket } from './tournaments';

export type Attachment = {
  gameId:string; gameRevision:number; tournamentId:string; tournamentRevision:number; match:string;
};
export type Option = Attachment & { name:string; round:string; best:number; ticket:Ticket };

export function attachmentOptions(game:Game, data:Data):Option[] {
  if (!game.ended_at || game.deleted_at || game.tournament) return [];
  const score=gameScore(game);
  const rivalry=data.rivalries.find(r=>r.id===game.rivalry_id && !r.deleted_at);
  if (!rivalry || score.a===score.b) return [];
  const a=sidePlayers(rivalry,'a'), b=sidePlayers(rivalry,'b');
  if (!a.length || a.length!==b.length || a.length>2) return [];
  const ids=[sideId(a),sideId(b)];
  const choices:Option[]=[];
  for (const t of data.tournaments??[]) {
    if (t.cancelled || t.deleted_at || Date.parse(game.started_at)<Date.parse(t.created)) continue;
    // An earlier result cannot be reused for a later rematch or series game.
    if (data.games.some(g=>!g.deleted_at && g.tournament?.id===t.id &&
      (ids.includes(g.tournament.a)||ids.includes(g.tournament.b)) &&
      (!g.ended_at || Date.parse(g.ended_at)>Date.parse(game.started_at)))) continue;
    for (const m of bracket(t,data.games).matches) {
      if (!m.ready || !m.a || !m.b || !ids.includes(m.a) || !ids.includes(m.b)) continue;
      const link=ticket(t,m,rivalry);
      if (link.start.a || link.start.b) continue;
      choices.push({gameId:game.id,gameRevision:game.revision,tournamentId:t.id,
        tournamentRevision:t.revision,match:m.id,name:t.name,round:m.round,best:m.best,ticket:link});
    }
  }
  return choices;
}

export function attachGame(data:Data, request:Attachment):Data {
  const game=data.games.find(g=>g.id===request.gameId);
  const option=game && attachmentOptions(game,data).find(o=>o.tournamentId===request.tournamentId &&
    o.match===request.match && o.gameRevision===request.gameRevision && o.tournamentRevision===request.tournamentRevision);
  if (!game || !option) throw Error('The game or bracket changed. Refresh and try again.');
  return {...data,
    games:data.games.map(g=>g===game?{...g,tournament:option.ticket,revision:g.revision+1}:g),
    tournaments:data.tournaments?.map(t=>t.id===option.tournamentId?{...t,revision:t.revision+1}:t)};
}
