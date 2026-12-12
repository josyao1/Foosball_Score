import { members } from './doubles';
import { gameScore } from './stats';
import { roundLabel, type Match, type Tournament } from './tournaments';

export const liveGame = (match: Match) => match.games.find(game => !game.ended_at);
export const startLabel = (match: Match) => match.best === 1 ? 'Start game' : 'Start game ' + (match.games.length + 1);

export function seriesLabel(match: Match, reverse = false) {
  if (match.best === 1) return '';
  const number = liveGame(match)?.tournament?.number ?? match.games.length + 1;
  const wins = reverse ? [...match.wins].reverse() : match.wins;
  return 'Game ' + number + ' · Best of ' + match.best + (wins.some(Boolean) ? ' · Series ' + wins.join('–') : '');
}

export function entryForPlayer(t: Tournament, playerId?: string) {
  return playerId ? t.entries.find(e => members(e).some(p => p.id === playerId)) : undefined;
}

// A lower-bracket slot fed from the main draw gets the loser. A bye can
// forward an undecided slot, so follow it to the actual deciding series.
function decidingSeries(matches: Match[], next: Match, slot: number) {
  const byId = new Map(matches.map(m => [m.id, m]));
  let target = next;
  let source = byId.get(target.sources[slot]);
  while (source?.bye) {
    target = source;
    source = byId.get(target.sources[target.a === null ? 1 : 0]);
  }
  if (!source) return;
  return { match: source, loser: target.group === 'Lower' && source.group === 'Winners' };
}

export function nextSeries(t: Tournament, matches: Match[], playerId?: string) {
  const entry = entryForPlayer(t, playerId);
  if (!entry || t.cancelled || t.deleted_at) return;
  const next = matches.find(m => !m.bye && !m.winner && (m.a === entry.id || m.b === entry.id));
  if (!next) return;
  const reversed = next.b === entry.id;
  const opponent = t.entries.find(p => p.id === (reversed ? next.a : next.b));
  const game = liveGame(next);
  const round = roundLabel(next.round);
  if (!opponent) {
    const source = decidingSeries(matches, next, reversed ? 0 : 1);
    let waiting = 'Waiting for opponent';
    if (source) {
      const { match, loser } = source;
      const names = [match.a, match.b].map(id => t.entries.find(p => p.id === id)?.name);
      const pairing = names.every(Boolean) ? names.join(' vs ') : roundLabel(match.round) + ', match ' + (match.index + 1);
      waiting = 'Plays the ' + (loser ? 'loser' : 'winner') + ' of ' + pairing;
    }
    return { next, round, summary: waiting, source: source?.match };
  }
  let score = '';
  if (game) {
    const points = gameScore(game);
    const mine = game.tournament!.a === entry.id ? 'a' : 'b';
    score = 'Live ' + points[mine] + '–' + points[mine === 'a' ? 'b' : 'a'];
  }
  return { next, round, game, opponent, summary: ['vs ' + opponent.name, score, seriesLabel(next, reversed)].filter(Boolean).join(' · ') };
}
