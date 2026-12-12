import {prepareGame,validateTournament} from './tournaments'
import { validateAvailability } from './playerAvailability';
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Game, BacklogData } from "./types";
import type { Repository, SaveGameOptions } from "./storage";
import { validatePlayerSettings } from './playerAppearance';
import { validateScoutingOverride } from './scouting';
import { validateNames } from "./storage";
import {createLeagueSync, type LeagueSyncResponse} from './leagueSync';
import { validateWeeklySettings } from './weeklyFeature';
const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
export const cloudConfigured = Boolean(url && key && (!import.meta.env.DEV || import.meta.env.VITE_USE_CLOUD === 'true'));
// League sync and game comments use the same anonymous browser connection.
let sharedClient: SupabaseClient | undefined;
export function leagueClient() {
  return sharedClient ??= createClient(url!, key!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

// Bound waits on weak Wi-Fi. A timed-out write might still have committed,
// so the scorer verifies goal IDs and the game revision before retrying.
function scoringRequest<T extends {abortSignal(signal:AbortSignal):unknown}>(request:T, timeoutMs:number) {
  if (typeof AbortSignal.timeout === 'function') request.abortSignal(AbortSignal.timeout(timeoutMs));
  return request;
}

export function createCloudRepository(): Repository {
  const client = leagueClient();
  function fail(error: { message: string; code?: string } | null) {
    if (error)
      throw new Error(
        error.code === "23505"
          ? "This rivalry or live game already exists. Refresh to see it."
          : error.message,
      );
  }
  let cache: Storage | undefined;
  try { if (typeof window !== 'undefined') cache = window.localStorage; } catch { /* Optional device cache. */ }
  const sync = createLeagueSync(async args => {
    const {data,error} = await scoringRequest(client.rpc('foos_sync_state',args),15000);
    fail(error);
    return data as LeagueSyncResponse;
  },cache,url ?? 'unconfigured');
  return {
    load: options => options?.fresh ? sync.reload() : sync.load(),
    async attachGame(request){
      const {error}=await client.rpc('foos_attach_tournament_game',{
        p_game:request.gameId,p_revision:request.gameRevision,p_tournament:request.tournamentId,
        p_version:request.tournamentRevision,p_match:request.match,
      });
      fail(error);
    },
    async saveTournament(t){
      validateTournament(t,await sync.reload())
      const {error}=await client.rpc('foos_tournament_update',{p_doc:t});fail(error)
    },
    async deleteTournament(t){
      const {error}=await client.rpc('foos_tournament_delete',{p_id:t.id,p_expected_revision:t.revision});fail(error)
    },
    async updateRecordChoice(choice) {
      const {data,error}=await client.from('foos_record_choices').update({game_id:choice.game_id,record_value:choice.record_value,revision:choice.revision+1})
        .eq('id',choice.id).eq('revision',choice.revision).select('revision').maybeSingle();
      fail(error);
      if(!data)throw new Error('This record choice changed on another device. Refresh and try again.');
    },
    async updateWeeklySettings(settings) {
      validateWeeklySettings(settings);
      const {data,error}=await client.from('foos_weekly_settings').update({
        enabled:settings.enabled,weekday:settings.weekday,override_week:settings.override_week,
        rivalry_id:settings.rivalry_id,game_id:settings.game_id,revision:settings.revision+1,
      }).eq('id',true).eq('revision',settings.revision).select('revision').maybeSingle();
      fail(error);
      if(!data)throw new Error('The weekly feature changed on another device. Reload settings and try again.');
    },
    async loadBacklog() {
      const {data,error}=await client.rpc('foos_load_backlog');fail(error);return data as BacklogData;
    },
    async restoreGame(g) {
      const {error}=await client.rpc('foos_restore_game',{p_id:g.id,p_expected_revision:g.revision});fail(error);
    },
    async purgeGame(g) {
      const {error}=await client.rpc('foos_purge_game',{p_id:g.id,p_expected_revision:g.revision});fail(error);
    },
    async restoreRivalry(r,expected) {
      const {error}=await client.rpc('foos_restore_rivalry',{p_id:r.id,p_deleted_at:r.deleted_at,p_expected_games:expected});fail(error);
    },
    async purgeRivalry(r,expected) {
      const {error}=await client.rpc('foos_purge_rivalry',{p_id:r.id,p_deleted_at:r.deleted_at,p_expected_games:expected});fail(error);
    },
    async createPlayer(name){
      const {data,error}=await client.from('foos_players').insert({name:name.trim()}).select().single();
      if(error?.code==='23505')throw new Error('This player already exists.');
      fail(error);return data;
    },
    async updatePlayer(player,input){
      const settings=validatePlayerSettings(input);
      const {error}=await client.rpc('foos_update_player',{p_id:player.id,p_expected_revision:player.settings_revision??0,p_name:settings.name,p_appearance:settings.appearance});
      if(error?.code==='23505')throw new Error('This player name is already in use.');
      fail(error);
    },
    async createTeamRivalry(a,b){
      const {data,error}=await client.rpc('foos_create_team_rivalry',{p_a:a,p_b:b});fail(error);return data;
    },
    async updateAvailability(player,input){
      const availability=validateAvailability(input);
      const {error}=await client.rpc('foos_set_availability',{p_id:player.id,p_expected_revision:player.availability_revision??0,p_availability:availability});
      fail(error);
    },
    async updateScoutingOverride(player,override){
      validateScoutingOverride(override);
      const {error}=await client.rpc('foos_set_scouting_override',{p_id:player.id,p_expected_revision:player.scouting_revision??0,p_override:override});
      fail(error);
    },
    async createRivalry(a, b) {
      validateNames(a, b);
      const { data, error } = await client
        .from("foos_rivalries")
        .insert({ player_a: a.trim(), player_b: b.trim() })
        .select()
        .single();
      fail(error);
      return data;
    },
    async saveGame(game: Game, options?: SaveGameOptions) {
      if(game.tournament){
        const d=await sync.reload(),saved=prepareGame(game,d,options?.notifySlack===true)
        const {data,error}=await scoringRequest(client.rpc('foos_tournament_game',{p_game:saved,p_version:d.tournaments!.find(t=>t.id===game.tournament!.id)!.revision,p_notify:options?.notifySlack===true}),10000)
        fail(error);return {...saved,revision:data as number}
      }
      const request = client.rpc(options?.notifySlack === false ? "foos_save_game_v3" : "foos_save_game_v2", {
        ...(options?.notifySlack === false ? {p_notify_slack:false} : {}),
        p_id: game.id,
        p_rivalry_id: game.rivalry_id,
        p_started_at: game.started_at,
        p_ended_at: game.ended_at,
        p_expected_revision: game.revision,
        p_lineup: game.lineup ?? null,
        p_goals: game.goals.map(
          ({ id, actor_side, rung, flags, elapsed_ms, occurred_at, lineup }) => ({
            id,
            actor_side,
            rung,
            flags,
            elapsed_ms,
            occurred_at,
            lineup: lineup ?? null,
          }),
        ),
      });
      const {data,error} = await (game.ended_at ? request : scoringRequest(request,10000));
      fail(error);
      return { ...game, revision: data as number };
    },
    async setGamePaused(game, paused) {
      const {data,error}=await client.rpc('foos_set_game_paused',{p_id:game.id,p_expected_revision:game.revision,p_paused:paused});
      fail(error); return data as Game;
    },
    async deleteGame(game){const {error}=await client.rpc('foos_delete_game',{p_id:game.id,p_expected_revision:game.revision});fail(error)},
    async deleteRivalry(id,expectedGames){const {error}=await client.rpc('foos_delete_rivalry',{p_id:id,p_expected_games:expectedGames});fail(error)},
    async discardGame(game) {
      const { error } = await client.rpc("foos_discard_game", {
        p_id: game.id,
        p_expected_revision: game.revision,
      });
      fail(error);
    },
  };
}
