import { defaultLineup, hasDistinctSides, rivalryMatchesProfile, sidePlayers, validateLineup } from './participants';
import { otherSide, type Game, type Lineup, type Rivalry, type Side } from './types';

export type Rosters = {Black: string[]; White: string[]};
export type GameFormat = '1v1' | '1v2' | '2v1' | '2v2';
export type Setup = {format: GameFormat; rosters: Rosters};

export function kitOrder(game: Game): [Side, Side] {
  const black = game.lineup?.black_side ?? 'a';
  return [black,otherSide(black)];
}

export function recentMatchups(games: Game[], rivalries: Rivalry[], profile: string | null) {
  const latest = new Map<string, Game>();
  for (const g of games) {
    if (g.deleted_at || g.tournament) continue;
    const last = latest.get(g.rivalry_id);
    if (!last || Date.parse(g.started_at) > Date.parse(last.started_at)) latest.set(g.rivalry_id, g);
  }
  return rivalries.filter(r => !r.deleted_at && latest.has(r.id) && hasDistinctSides(r))
    .map(rivalry => ({rivalry, game: latest.get(rivalry.id)!, mine: rivalryMatchesProfile(rivalry, profile)}))
    .sort((x,y) => Number(y.mine) - Number(x.mine) || Date.parse(y.game.started_at) - Date.parse(x.game.started_at))
    .slice(0,3);
}

// Replay the positions at the end of the game, without its swap timestamps.
export function repeatSetup(rivalry: Rivalry, game: Game): Setup {
  const lineup = game.lineup ?? defaultLineup(rivalry);
  const ids = (side: Side) => [...new Set([lineup[side].defense, lineup[side].attack])];
  const [black,white] = kitOrder(game);
  const rosters = {Black:ids(black), White:ids(white)};
  const format = rosters.Black.length === 2
    ? (rosters.White.length === 2 ? '2v2' : '2v1')
    : (rosters.White.length === 2 ? '1v2' : '1v1');
  return {format,rosters};
}

export function canScramble(rivalry: Rivalry) {
  const a = sidePlayers(rivalry,'a'), b = sidePlayers(rivalry,'b');
  return a.length === 2 && b.length === 2 && new Set([...a,...b].map(p => p.id)).size === 4;
}

// Each new team gets one player from each original pair. On a redraw, switch
// one original pair's colors to change partners. When a matchup comes back,
// reverse its colors so nobody stays on the same side for three previews.
export function scrambleSetup(rivalry: Rivalry, previous?: Rosters, twoBack?: Rosters): Setup {
  if (!canScramble(rivalry)) throw new Error('Scrambling requires four different players.');
  const rosters: Rosters = {Black:[], White:[]};
  const swapSide = previous && !twoBack ? (Math.random() < 0.5 ? 'a' : 'b') : null;
  for (const side of ['a','b'] as const) {
    const [first,second] = sidePlayers(rivalry,side);
    let firstIsBlack: boolean;
    if (twoBack) firstIsBlack = twoBack.White.includes(first.id);
    else if (previous) firstIsBlack = previous.Black.includes(first.id) !== (side === swapSide);
    else firstIsBlack = Math.random() < 0.5;
    rosters.Black.push(firstIsBlack ? first.id : second.id);
    rosters.White.push(firstIsBlack ? second.id : first.id);
  }
  // The first slot is defense and the second is attack, independent of color.
  if (Math.random() < 0.5) rosters.Black.reverse();
  if (Math.random() < 0.5) rosters.White.reverse();
  return {format:'2v2', rosters};
}

function reversed(rivalry: Rivalry, rosters: Rosters) {
  return sidePlayers(rivalry,'a').some(p => rosters.White.includes(p.id));
}

export function startingLineup(rivalry: Rivalry, rosters: Rosters): Lineup {
  // A rivalry may have been saved in the opposite order from today's picks.
  const positions = (ids: string[]) => ({defense:ids[0], attack:ids[ids.length-1]});
  const flip = reversed(rivalry,rosters);
  const [a,b] = flip ? [rosters.White,rosters.Black] : [rosters.Black,rosters.White];
  const lineup: Lineup = {a:positions(a), b:positions(b)};
  if (flip) lineup.black_side = 'b';
  validateLineup(lineup,rivalry);
  return lineup;
}

export function liveMatch(games: Game[], rivalryId: string, excludeId?: string) {
  return games.find(g => g.rivalry_id === rivalryId && !g.ended_at && !g.deleted_at && g.id !== excludeId);
}

export function freshGame(rivalry: Rivalry, rosters?: Rosters): Game {
  return {
    id:crypto.randomUUID(), rivalry_id:rivalry.id, started_at:new Date().toISOString(),
    ended_at:null, revision:0, goals:[],
    lineup:rosters ? startingLineup(rivalry,rosters) : defaultLineup(rivalry),
  };
}
