import { sidePlayers } from './participants';
import type { BookCandidate, BookFormat } from './recordBook';
import { winner } from './stats';
import { bracket, type Tournament } from './tournaments';
import type { Game, Player, Rivalry } from './types';

type Add = (id:string, candidate:BookCandidate)=>void;

// Each streak belongs to its exact pairing (or player for series), across draws
// and side changes. Other people's games never interrupt it.
function streakTracker(id:string, add:Add) {
  const running = new Map<string, BookCandidate>();
  return (players:Player[], games:Game[], won:boolean, context?:string) => {
    const key = JSON.stringify(players.map(p=>p.id).sort());
    if (!won) { running.delete(key); return; }
    const prior = running.get(key);
    const entry = {
      key:prior?.key ?? key+':'+games[0].id, players, context,
      label:players.map(p=>p.name).join(' & '), value:(prior?.value??0)+1,
      gameIds:[...(prior?.gameIds??[]), ...games.map(g=>g.id)], at:games.at(-1)!.ended_at!
    };
    running.set(key,entry);
    add(id,entry);
  };
}

export function careerRecords(games:Game[], parents:Map<string,Rivalry>, tournaments:Tournament[], format:BookFormat, add:Add) {
  const records = new Map<string,{player:Player; wins:number; games:Game[]}>();
  const partners = new Map<string,Map<string,Game>>();
  const pairStreak = streakTracker('pairStreak',add);
  for (const game of games) {
    const rivalry = parents.get(game.rivalry_id)!;
    const won = winner(game);
    const teams = {a:sidePlayers(rivalry,'a'),b:sidePlayers(rivalry,'b')};
    for (const side of ['a','b'] as const) {
      const team = teams[side];
      if (teams.a.length===2 && teams.b.length===2) pairStreak(team,[game],won===side);
      if (!won) continue;
      for (const player of team) {
        const row = records.get(player.id) ?? {player,wins:0,games:[]};
        records.set(player.id,row);
        row.games.push(game);
        if (won!==side) continue;
        row.wins++;
        const partner = team.find(p=>p.id!==player.id);
        if (!partner) continue;
        const beatenWith = partners.get(player.id) ?? new Map<string,Game>();
        if (beatenWith.has(partner.id)) continue;
        beatenWith.set(partner.id,game);
        partners.set(player.id,beatenWith);
        add('partners',{key:player.id, label:player.name, players:[player], value:beatenWith.size,
          at:game.ended_at!, gameIds:Array.from(beatenWith.values(),g=>g.id)});
      }
    }
  }

  // A current career percentage can fall. Never rank a player's earlier peak.
  for (const {player,wins,games:played} of records.values()) {
    if (played.length<10) continue;
    add('winRate',{key:player.id,label:player.name,players:[player],value:wins/played.length,
      context:wins+'W–'+(played.length-wins)+'L',at:played.at(-1)!.ended_at!,gameIds:played.map(g=>g.id)});
  }

  if (format==='teams') return;
  const series = tournaments.flatMap(t=>{
    if (t.doubles || t.seeding!=='Elo' || t.cancelled || t.deleted_at) return [];
    const seeds = new Map(t.entries.map((e,i)=>[e.id,i+1]));
    return bracket(t,games).matches.flatMap(m=>{
      if (!m.winner || !m.loser || m.bye || m.forfeit || !m.games.length) return [];
      return [{match:m, seeds, at:Date.parse(m.games.at(-1)!.ended_at!)}];
    });
  }).sort((a,b)=>a.at-b.at || a.match.games[0].id.localeCompare(b.match.games[0].id));
  const upsetStreak = streakTracker('upsetStreak',add);
  for (const {match,seeds} of series) {
    const last = match.games.at(-1)!;
    const rivalry = parents.get(last.rivalry_id)!;
    const winnerSeed = seeds.get(match.winner!)!, loserSeed = seeds.get(match.loser!)!;
    for (const side of ['a','b'] as const) {
      const upset = last.tournament![side]===match.winner && winnerSeed>loserSeed;
      upsetStreak(sidePlayers(rivalry,side),match.games,upset,'Latest · #'+winnerSeed+' over #'+loserSeed);
    }
  }
}
