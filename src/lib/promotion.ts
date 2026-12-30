import { gameScore, clock, duration } from './stats';
import type { Data, Game, Player } from './types';
import type { Match, Tournament } from './tournaments';

// A single shared draw, independent of the rivalry's ordinary games.
export const PLAYOFF_ID = '98f44891-e133-42c4-b545-91f69d15fc86';
export const PLAYOFF_NAME = 'Aiden vs Frank';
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

// Keep the dedicated series out of the regular tournament list.
export function promotionView(data: Data) {
  const playoff=data.tournaments?.find(t=>t.id===PLAYOFF_ID);
  return {
    playoff,
    tournaments: playoff ? data.tournaments?.filter(t=>t.id!==PLAYOFF_ID) : data.tournaments,
  };
}

export function playoffNotice(t:Tournament, m:Match, game:Game) {
  const k=game.tournament!, s=gameScore(game);
  const name=(id:string)=>t.entries.find(p=>p.id===id)!.name;
  const [winner,loser]=s.a>s.b ? [k.a,k.b] : [k.b,k.a];
  const [a,b]=m.wins, high=Math.max(a,b), low=Math.min(a,b);
  const leader=name((a>b?m.a:m.b)!);
  const status=m.winner ? '🎟️ '+leader+' wins the series '+high+'–'+low+'!'
    : a===b ? (a===3?'Tied 3–3. Game 7 decides the series.':'Series tied '+a+'–'+b+'.')
    : leader+' leads '+high+'–'+low+'.'+(high===3?' One win away.':'');
  return [
    name(winner)+' '+Math.max(s.a,s.b)+'–'+Math.min(s.a,s.b)+' '+name(loser)+' · '+clock(duration(game)),
    '🏆 '+PLAYOFF_NAME+' · Game '+k.number+' of 7',
    status,
  ].join('\n');
}
