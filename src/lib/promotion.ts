import { SEASON_ONE_START } from './seasonDates';
import { gameScore, isWinningScore, clock, duration } from './stats';
import type { Data, Game, Player, Rivalry } from './types';
import type { Match, Tournament } from './tournaments';

// A single shared draw, independent of the rivalry's ordinary games.
export const PLAYOFF_ID = '98f44891-e133-42c4-b545-91f69d15fc86';
export const PLAYOFF_NAME = 'D1 promotion playoff';
export const finalists = ['aiden','frank'] as const;
export const isPlayoff = (game: Game) => game.tournament?.id === PLAYOFF_ID;

export function promotionDraw(players: Player[]): Tournament | undefined {
  const entries = finalists.map(name => players.find(p => p.name.trim().toLowerCase() === name));
  if (!entries[0] || !entries[1]) return;
  return {
    id: PLAYOFF_ID, name: PLAYOFF_NAME, revision: 0, created: new Date().toISOString(),
    best: 7, double: false, seeding: 'Manual', rounds: {}, forfeits: {},
    entries: [entries[0],entries[1]].map(({id,name}) => ({id,name,penalty:0,rating:0})),
  };
}

// Promote only the winner of a complete, on-time series. Never use an
// unrelated rivalry result, a forfeit or an incomplete sync as the decider.
export function promotedId(draw: Tournament, games: Game[]) {
  if (draw.id !== PLAYOFF_ID || draw.cancelled || draw.deleted_at || draw.best !== 7 ||
      draw.entries.length !== 2 || draw.entries.some((entry,i)=>entry.name.trim().toLowerCase()!==finalists[i])) return;
  const series = games.filter(g=>isPlayoff(g) && !g.deleted_at).sort((a,b)=>a.tournament!.number-b.tournament!.number);
  const wins = [0,0];
  for (const [i,g] of series.entries()) {
    const k = g.tournament!, scores = gameScore(g);
    if (!g.ended_at || !(Date.parse(g.ended_at)<SEASON_ONE_START) || !isWinningScore(scores) ||
        k.number !== i+1 || k.match !== 'W1-0' || k.start.a || k.start.b || k.a===k.b ||
        !draw.entries.every(e=>e.id===k.a || e.id===k.b)) return;
    const id = scores.a>scores.b ? k.a : k.b;
    if (++wins[draw.entries[0].id===id?0:1] === 4) return i===series.length-1 ? id : undefined;
  }
}

// Project the result onto the roster and both rivalry sides without changing
// the stored player, the game history or previously saved tournament orders.
export function promotionView(data: Data) {
  const playoff=data.tournaments?.find(t=>t.id===PLAYOFF_ID);
  const id=playoff && promotedId(playoff,data.games);
  const mark=(p:Player)=>p.id===id ? {...p,seasonOnePromoted:true} : p;
  const roster=(r:Rivalry):Rivalry=>!r.members ? r : {...r,members:{
    a:r.members.a.map(mark), b:r.members.b.map(mark),
  }};
  return {
    playoff,
    tournaments: playoff ? data.tournaments?.filter(t=>t.id!==PLAYOFF_ID) : data.tournaments,
    players:id ? data.players?.map(mark) : data.players,
    rivalries:id ? data.rivalries.map(roster) : data.rivalries,
  };
}

export function playoffNotice(t:Tournament, m:Match, game:Game) {
  const k=game.tournament!, s=gameScore(game);
  const name=(id:string)=>t.entries.find(p=>p.id===id)!.name;
  const [winner,loser]=s.a>s.b ? [k.a,k.b] : [k.b,k.a];
  const [a,b]=m.wins, high=Math.max(a,b), low=Math.min(a,b);
  const leader=name((a>b?m.a:m.b)!);
  const status=m.winner ? '🎟️ '+leader+' wins the series '+high+'–'+low+' and earns the D1 spot for Season 1!'
    : a===b ? (a===3?'Tied 3–3. Game 7 decides who goes up.':'Series tied '+a+'–'+b+'.')
    : leader+' leads '+high+'–'+low+'.'+(high===3?' One win from D1.':'');
  return [
    name(winner)+' '+Math.max(s.a,s.b)+'–'+Math.min(s.a,s.b)+' '+name(loser)+' · '+clock(duration(game)),
    '🏆 '+t.name+' · Game '+k.number+' of 7',
    status,
  ].join('\n');
}
