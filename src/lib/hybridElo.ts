import { seasonTransition } from './seasons';
import { DoublesHistory } from './doublesElo';
import { ELO_CALIBRATION } from './eloCalibration';
import { weeklyMovers, ELO_RULES, eloMarginWeight, eloNumber, type EloMode, type EloRow, type EloGame, type EloChange, type FormatRecord } from './elo';
import { probability, RATING_SCALE, type RatingEvidence } from './eloFit';
import { leaderPeriodStart } from './leaderboard';
import { allPlayers, hasDistinctSides, sidePlayers } from './participants';
import { score } from './stats';
import type { EloCalibration, FrozenModePlayer } from './hybridEloTypes';
import type { Game, Player, Rivalry } from './types';

export const STANDARD_ELO_K = 32;
// League-specific starting ratings follow player IDs through display-name changes.
const startingRatings = new Map<string,number>([
  ['73dd2179-bbb2-4948-948f-52f5b3d8a039',1050], // Senara
  ['0301016f-64a9-4d7a-a4ba-1d235aec4b9a',1050], // Joanna
  ['cbf23210-808d-43df-a089-a8929c899200',1050], // Alex
]);
// Only the original calibration roster uses the historical 1500 baseline.
export const NEW_PLAYER_ELO = 1200;
export const startingElo = (id:string, calibration:EloCalibration=ELO_CALIBRATION) =>
  startingRatings.get(id) ?? (Object.hasOwn(calibration.playerNames,id) ? ELO_RULES.initial : NEW_PLAYER_ELO);
// Frozen ratings are relative to 1500. Keep their original deltas when correcting a player's start.
const frozenOffset = (id:string) => (startingRatings.get(id) ?? ELO_RULES.initial) - ELO_RULES.initial;

const emptyRecord=():FormatRecord=>({played:0,wins:0,losses:0,draws:0});
function addResult(record:FormatRecord,outcome:number) {
  record.played++;
  if(outcome===1)record.wins++;else if(outcome===0)record.losses++;else record.draws++;
}
export type HybridEloFit={
  model:'hybrid';
  doublesHistory:Pick<DoublesHistory,'predict'>;
  roster:Player[];
  ratings:Record<string,number>;
  values:number[];
  evidence:RatingEvidence[];
  cutoff:string;
};
/** One shared, immutable settlement rule for actual games AND hypothetical previews. */
export function standardEloUpdate(
  ratings:Record<string,number>,aIds:string[],bIds:string[],outcome:number,margin:number,
  history?:Pick<DoublesHistory,'predict'>,
) {
  const ids=[...aIds,...bIds];
  if(!aIds.length||!bIds.length||aIds.length>2||bIds.length>2 ||
    new Set(ids).size!==ids.length || ids.some(id=>!Number.isFinite(ratings[id])) ||
    !Number.isFinite(margin)||margin<0||![0,.5,1].includes(outcome))return null;
  const average=(members:string[])=>members.reduce((sum,id)=>sum+ratings[id],0)/members.length;
  const doubles=aIds.length===2&&bIds.length===2
    ? (history??new DoublesHistory()).predict(ratings,aIds,bIds) : undefined;
  const expected=doubles?.expected??probability((average(aIds)-average(bIds)+
    ELO_RULES.handicap*(aIds.length-bIds.length))/RATING_SCALE);
  const formatWeight=aIds.length===1&&bIds.length===1?1:
    aIds.length===bIds.length?ELO_RULES.teamWeight:ELO_RULES.unevenWeight;
  const marginMultiplier=eloMarginWeight(margin,outcome===.5);
  const swing=STANDARD_ELO_K*formatWeight*marginMultiplier*(outcome-expected);
  const changes=[
    ...aIds.map(id=>({id,side:'a' as const,before:ratings[id],
      after:ratings[id]+swing/aIds.length,delta:swing/aIds.length,expected})),
    ...bIds.map(id=>({id,side:'b' as const,before:ratings[id],
      after:ratings[id]-swing/bIds.length,delta:-swing/bIds.length,expected:1-expected})),
  ];
  return {expected,marginMultiplier,formatWeight,changes,doubles};
}
/**
 * The 254 pre-cutover games and their Bradley–Terry results are stored as a
 * snapshot. They are NEVER refitted after a newer opponent result.
 * Later games are replayed chronologically from the frozen player ratings.
 *
 * Editing/deleting an older game does not silently change the frozen baseline.
 * Editing a later game correctly changes the dependent later-game replay.
 */
export function hybridEloRatings(
  games:Game[],rivalries:Rivalry[],players:Player[]=[],mode:EloMode='all',
  now=Date.now(),calibration:EloCalibration=ELO_CALIBRATION,
) {
  const cutoff=Date.parse(calibration.cutoff),weekStart=leaderPeriodStart('week',now);
  const historicalIds=new Set(calibration.catalog.map(([id])=>id));
  const currentParents=rivalries.filter(r=>!r.deleted_at&&hasDistinctSides(r)&&
    (['a','b'] as const).every(side=>{
      const members=sidePlayers(r,side);
      return members.length>0&&members.length<=2&&new Set(members.map(p=>p.id)).size===members.length;
    }));
  const parents=new Map(currentParents.map(r=>[r.id,r]));
  const currentGames=new Map(games.map(g=>[g.id,g]));
  const registered=new Map(allPlayers(currentParents,players).map(p=>[p.id,p]));
  for(const [id,name] of Object.entries(calibration.playerNames))
    if(!registered.has(id))registered.set(id,{id,name,created_at:''});
  const roster=[...registered.values()].sort((a,b)=>a.id.localeCompare(b.id));
  const modeSnapshot=calibration.modes[mode];
  const rowById=new Map<string,EloRow>(roster.map(player=>{
    const frozen:FrozenModePlayer|undefined=modeSnapshot.rows[player.id];
    const initial=startingElo(player.id,calibration);
    const offset=frozenOffset(player.id);
    const trail=frozen?.history??[];
    const history=trail.map(([gameIndex,rawRating,participated],i)=>{
      const [gameId,at]=calibration.catalog[gameIndex];
      const rating=rawRating+offset;
      const before=i?trail[i-1][1]+offset:initial;
      return {gameId,at,before,rating,delta:rating-before,participated:participated===1};
    });
    const fr=calibration.records[player.id];
    return [player.id,{
      player,rating:frozen ? frozen.rating+offset : initial,rank:null,
      played:frozen?.played??0,wins:frozen?.wins??0,losses:frozen?.losses??0,
      draws:frozen?.draws??0,peak:frozen ? frozen.peak+offset : initial,
      weekDelta:0,weekGames:0,history,
      records:{singles:{...(fr?.singles??emptyRecord())},
        doubles:{...(fr?.doubles??emptyRecord())},
        uneven:{...(fr?.uneven??emptyRecord())}},
    }];
  }));
  const impacts=new Map<string,EloGame>();
  for(const [id,frozen] of Object.entries(modeSnapshot.impacts)) {
    const game=currentGames.get(id);
    const rivalry=game&&parents.get(game.rivalry_id);
    if(!game||!rivalry)continue;
    const changes=frozen.changes.flatMap(([playerId,side,before,after,expected])=>{
      const row=rowById.get(playerId);
      const offset=frozenOffset(playerId);
      return row?[{player:row.player,side,before:before+offset,after:after+offset,delta:after-before,expected} as EloChange]:[];
    });
    impacts.set(id,{game,rivalry,changes,marginMultiplier:frozen.multiplier,method:'legacy'});
  }
  let gameCount=Object.keys(modeSnapshot.impacts).length;
  const post=games.filter(game=>parents.has(game.rivalry_id)&&!historicalIds.has(game.id)&&
    !game.deleted_at&&game.ended_at&&Number.isFinite(Date.parse(game.started_at))&&
    Date.parse(game.started_at)<=Date.parse(game.ended_at)&&
    Date.parse(game.ended_at)>cutoff&&Date.parse(game.ended_at)<=now)
    .sort((a,b)=>Date.parse(a.ended_at!)-Date.parse(b.ended_at!)||
      Date.parse(a.started_at)-Date.parse(b.started_at)||a.id.localeCompare(b.id));
  const advanceSeason=seasonTransition([...rowById.values()]);
  const doublesHistory=new DoublesHistory();
  for(const game of post) {
    advanceSeason(Date.parse(game.ended_at!));
    const rivalry=parents.get(game.rivalry_id)!;
    const a=sidePlayers(rivalry,'a'),b=sidePlayers(rivalry,'b');
    const format=a.length===1&&b.length===1?'singles':a.length===2&&b.length===2?'doubles':'uneven';
    const s=score(game.goals),outcome=s.a===s.b?.5:s.a>s.b?1:0;
    for(const player of a)addResult(rowById.get(player.id)!.records[format],outcome);
    for(const player of b)addResult(rowById.get(player.id)!.records[format],1-outcome);
    if(mode==='solo'&&format!=='singles'||mode==='team'&&format==='singles')continue;
    const current=Object.fromEntries([...rowById].map(([id,row])=>[id,row.rating]));
    const aIds=a.map(p=>p.id),bIds=b.map(p=>p.id);
    const update=standardEloUpdate(current,aIds,bIds,outcome,Math.abs(s.a-s.b),doublesHistory);
    if(!update)continue;
    if(update.doubles)doublesHistory.record(aIds,bIds,outcome);
    gameCount++;
    const changes:EloChange[]=[];
    for(const change of update.changes) {
      const row=rowById.get(change.id)!;
      row.rating=change.after;
      row.peak=Math.max(row.peak,change.after);
      row.played++;
      const won=change.side==='a'?outcome:1-outcome;
      if(won===1)row.wins++;else if(won===0)row.losses++;else row.draws++;
      if(Date.parse(game.ended_at!)>=weekStart){row.weekDelta+=change.delta;row.weekGames++;}
      row.history.push({gameId:game.id,at:game.ended_at!,before:change.before,
        rating:change.after,delta:change.delta,participated:true});
      changes.push({player:row.player,side:change.side,before:change.before,after:change.after,
        delta:change.delta,expected:change.expected});
    }
    impacts.set(game.id,{game,rivalry,changes,marginMultiplier:update.marginMultiplier,method:'standard',doubles:update.doubles});
  }
  advanceSeason(now);
  const rows=[...rowById.values()].filter(row=>row.records.singles.played>0)
    .sort((a,b)=>Number(b.played>0)-Number(a.played>0) ||
      Number(b.rating.toFixed(1))-Number(a.rating.toFixed(1)) ||
      a.player.name.localeCompare(b.player.name)||a.player.id.localeCompare(b.player.id));
  rows.forEach((row,i)=>{row.rank=row.played?
    i>0&&eloNumber(rows[i-1].rating)===eloNumber(row.rating)?rows[i-1].rank:i+1:null;});
  const allRows=[...rowById.values()];
  const fit:HybridEloFit={model:'hybrid',roster,cutoff:calibration.cutoff,doublesHistory,
    ratings:Object.fromEntries(allRows.map(row=>[row.player.id,row.rating])),
    values:roster.map(player=>(rowById.get(player.id)!.rating-ELO_RULES.initial)/RATING_SCALE),
    evidence:[]};
  return {fit,rows,allRows,impacts,gameCount,weekStart,
    calibrationCutoff:calibration.cutoff,
    ...weeklyMovers(rows)};
}
