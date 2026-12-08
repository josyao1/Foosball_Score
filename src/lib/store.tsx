import type {Attachment} from './attachGame';
import { PlayerAppearanceContext } from './PlayerAppearanceContext';
import { useProfile, selectProfile } from './profile';
import { defaultLineup, rosterKey, sidePlayers } from './participants';
import {
  createContext,
  useCallback,useMemo,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import type { Data, Game, Rivalry, Player, PlayerSettings, ScoutingOverride, AvailabilityDraft } from "./types";
import {refreshDelay} from './refreshSchedule';
import { LocalRepository, STORAGE_KEY } from "./storage";
import type { Repository, SaveGameOptions } from "./storage";
import { cloudConfigured, createCloudRepository } from "./supabase";
import {eligible,type Tournament} from './tournaments'
function previewSeed(): Data|undefined{
 if(import.meta.env.VITE_TOURNAMENT_SANDBOX!=='yes')return
 return {"tournaments":[{"id":"7ee2dc81-ae5e-4d32-bd8a-7979be68da4d","best":1,"name":"Inaugural RANKED Tournament","double":true,"rounds":{"Final":3,"Semifinals":3,"Final reset":3,"Grand final":3},"created":"2026-12-08T18:24:42.831Z","entries":[{"id":"df780c70-3562-440e-9b25-a093a80612f5","name":"andrew","rating":1966.485045488658,"penalty":0},{"id":"3860fa3a-3549-4a32-b6dd-537fc1552b07","name":"kevin","rating":1733.7617803296248,"penalty":0},{"id":"64d9ba49-3f05-46db-b27a-c5d54702477a","name":"brooks","rating":1724.4565877536663,"penalty":0},{"id":"176c0e6d-7e7c-4377-bd67-879d2dd54ca4","name":"josh","rating":1723.511794191902,"penalty":0},{"id":"83855515-7257-4399-ad94-a47cc8639b16","name":"chris","rating":1653.2746064314183,"penalty":0},{"id":"8acbcc76-2033-490e-b0bd-da040892cb8c","name":"drew","rating":1422.1882063533358,"penalty":0},{"id":"7610ca64-47d1-43a4-91a6-24eb66849983","name":"max","rating":1377.8766657243186,"penalty":0},{"id":"f15fe0a7-a277-4669-898c-1fef2466ae9d","name":"aiden","rating":1354.769491202854,"penalty":0},{"id":"c35fa305-4eda-4263-afea-e2aca52cc97b","name":"frank","rating":1290.3574880708927,"penalty":0},{"id":"4e6f1ce2-9270-4039-a071-f078324ee7a3","name":"jeremy","rating":1189.453432583248,"penalty":0},{"id":"8303a652-69d0-41b6-82db-88a21338143e","name":"thomas","rating":1085.2185191226963,"penalty":0}],"forfeits":{},"revision":1},{"id":"27575ccc-0d5e-40a3-83ba-ed52de648873","best":1,"name":"Inaugural Random Tourney","double":true,"rounds":{},"created":"2026-12-08T06:38:37.881Z","entries":[{"id":"83855515-7257-4399-ad94-a47cc8639b16","name":"chris","rating":1653.2746064314183,"penalty":0},{"id":"4e6f1ce2-9270-4039-a071-f078324ee7a3","name":"jeremy","rating":1189.453432583248,"penalty":0},{"id":"64d9ba49-3f05-46db-b27a-c5d54702477a","name":"brooks","rating":1724.4565877536663,"penalty":0},{"id":"176c0e6d-7e7c-4377-bd67-879d2dd54ca4","name":"josh","rating":1723.511794191902,"penalty":0},{"id":"f15fe0a7-a277-4669-898c-1fef2466ae9d","name":"aiden","rating":1354.769491202854,"penalty":0},{"id":"8acbcc76-2033-490e-b0bd-da040892cb8c","name":"drew","rating":1422.1882063533358,"penalty":0},{"id":"c35fa305-4eda-4263-afea-e2aca52cc97b","name":"frank","rating":1290.3574880708927,"penalty":0},{"id":"8303a652-69d0-41b6-82db-88a21338143e","name":"thomas","rating":1085.2185191226963,"penalty":0},{"id":"3860fa3a-3549-4a32-b6dd-537fc1552b07","name":"kevin","rating":1733.7617803296248,"penalty":0},{"id":"df780c70-3562-440e-9b25-a093a80612f5","name":"andrew","rating":1966.485045488658,"penalty":0},{"id":"7610ca64-47d1-43a4-91a6-24eb66849983","name":"max","rating":1377.8766657243186,"penalty":0}],"forfeits":{},"revision":31}],"players":[{"id":"df780c70-3562-440e-9b25-a093a80612f5","name":"andrew","created_at":"2026-12-08T06:38:37.881Z"},{"id":"3860fa3a-3549-4a32-b6dd-537fc1552b07","name":"kevin","created_at":"2026-12-08T06:38:37.881Z"},{"id":"64d9ba49-3f05-46db-b27a-c5d54702477a","name":"brooks","created_at":"2026-12-08T06:38:37.881Z"},{"id":"176c0e6d-7e7c-4377-bd67-879d2dd54ca4","name":"josh","created_at":"2026-12-08T06:38:37.881Z"},{"id":"83855515-7257-4399-ad94-a47cc8639b16","name":"chris","created_at":"2026-12-08T06:38:37.881Z"},{"id":"8acbcc76-2033-490e-b0bd-da040892cb8c","name":"drew","created_at":"2026-12-08T06:38:37.881Z"},{"id":"7610ca64-47d1-43a4-91a6-24eb66849983","name":"max","created_at":"2026-12-08T06:38:37.881Z"},{"id":"f15fe0a7-a277-4669-898c-1fef2466ae9d","name":"aiden","created_at":"2026-12-08T06:38:37.881Z"},{"id":"c35fa305-4eda-4263-afea-e2aca52cc97b","name":"frank","created_at":"2026-12-08T06:38:37.881Z"},{"id":"4e6f1ce2-9270-4039-a071-f078324ee7a3","name":"jeremy","created_at":"2026-12-08T06:38:37.881Z"},{"id":"8303a652-69d0-41b6-82db-88a21338143e","name":"thomas","created_at":"2026-12-08T06:38:37.881Z"}],"rivalries":[{"id":"5d03b4c2-d8f3-48fa-9311-3afa5c5d49d2","player_a":"frank","player_b":"andrew","members":{"a":[{"id":"c35fa305-4eda-4263-afea-e2aca52cc97b","name":"frank","created_at":"2026-12-08T06:38:37.881Z"}],"b":[{"id":"df780c70-3562-440e-9b25-a093a80612f5","name":"andrew","created_at":"2026-12-08T06:38:37.881Z"}]},"created_at":"2026-12-08T20:57:40.932+00:00"},{"id":"d78f2cec-11d3-41d9-b189-c61451c3b7f9","player_a":"thomas","player_b":"kevin","members":{"a":[{"id":"8303a652-69d0-41b6-82db-88a21338143e","name":"thomas","created_at":"2026-12-08T06:38:37.881Z"}],"b":[{"id":"3860fa3a-3549-4a32-b6dd-537fc1552b07","name":"kevin","created_at":"2026-12-08T06:38:37.881Z"}]},"created_at":"2026-12-08T21:04:38.323+00:00"},{"id":"91963893-328c-4c96-8b4c-36f64744cc4d","player_a":"drew","player_b":"max","members":{"a":[{"id":"8acbcc76-2033-490e-b0bd-da040892cb8c","name":"drew","created_at":"2026-12-08T06:38:37.881Z"}],"b":[{"id":"7610ca64-47d1-43a4-91a6-24eb66849983","name":"max","created_at":"2026-12-08T06:38:37.881Z"}]},"created_at":"2026-12-08T21:13:14.637+00:00"}],"games":[{"id":"871599d8-5afc-4f39-a9eb-010bef46107a","started_at":"2026-12-08T20:57:40.932+00:00","ended_at":"2026-12-08T21:03:46.67+00:00","rivalry_id":"5d03b4c2-d8f3-48fa-9311-3afa5c5d49d2","goals":[{"id":"a22fa7ec-3a10-452d-9eef-ef2b17f59a2c","rung":"attacker","flags":[],"actor_side":"b","elapsed_ms":58698,"occurred_at":"2026-12-08T20:59:00.744+00:00"},{"id":"aa85bd5c-3ded-4cec-bdcf-bd23ef68c5e5","rung":"middle","flags":[],"actor_side":"b","elapsed_ms":63598,"occurred_at":"2026-12-08T20:59:05.644+00:00"},{"id":"88f0f9da-1302-4e3f-848b-a89b26f764f9","rung":"defender","flags":[],"actor_side":"b","elapsed_ms":128625,"occurred_at":"2026-12-08T21:00:10.671+00:00"},{"id":"687f0eb4-a676-486d-827f-15e95e6dc2c2","rung":"middle","flags":[],"actor_side":"b","elapsed_ms":149062,"occurred_at":"2026-12-08T21:00:31.108+00:00"},{"id":"72605ebe-9aa5-42b8-8f87-3c37ff66470a","rung":"attacker","flags":[],"actor_side":"a","elapsed_ms":175016,"occurred_at":"2026-12-08T21:00:57.062+00:00"},{"id":"7f8ba9d0-d92d-457b-8720-c1e469d824d8","rung":"goalie","flags":[],"actor_side":"b","elapsed_ms":203470,"occurred_at":"2026-12-08T21:01:25.516+00:00"},{"id":"6434a403-8c0c-4f13-9313-5e0eeb4115b7","rung":"defender","flags":["bank"],"actor_side":"b","elapsed_ms":258957,"occurred_at":"2026-12-08T21:02:21.003+00:00"},{"id":"751dd3af-9b06-4b1d-83ec-3ca8272bbc4f","rung":"defender","flags":[],"actor_side":"b","elapsed_ms":296034,"occurred_at":"2026-12-08T21:02:58.08+00:00"},{"id":"9b200396-aa7a-4aac-a9c6-1f5ee456c047","rung":"middle","flags":[],"actor_side":"b","elapsed_ms":304134,"occurred_at":"2026-12-08T21:03:06.18+00:00"},{"id":"c55cb369-2bec-4cbf-b2c4-57ffda346d7a","rung":"middle","flags":[],"actor_side":"b","elapsed_ms":323237,"occurred_at":"2026-12-08T21:03:25.283+00:00"},{"id":"19240259-f887-48fd-bf97-e7df41bb237d","rung":"attacker","flags":["dunk"],"actor_side":"b","elapsed_ms":334086,"occurred_at":"2026-12-08T21:03:36.132+00:00"}],"revision":1,"tournament":{"a":"c35fa305-4eda-4263-afea-e2aca52cc97b","b":"df780c70-3562-440e-9b25-a093a80612f5","id":"27575ccc-0d5e-40a3-83ba-ed52de648873","match":"W1-5","start":{"a":0,"b":0},"number":1}},{"id":"dfe5aa02-4891-4394-8bb8-3ebf7a9a057b","started_at":"2026-12-08T21:04:38.323+00:00","ended_at":"2026-12-08T21:12:47.344+00:00","rivalry_id":"d78f2cec-11d3-41d9-b189-c61451c3b7f9","goals":[{"id":"b01eda37-e724-4fc1-83a9-d99bdd8398a3","rung":"attacker","flags":[],"actor_side":"b","elapsed_ms":58915,"occurred_at":"2026-12-08T21:05:51.588+00:00"},{"id":"451f2e71-8c7d-4ac8-8618-e72baf30508f","rung":"middle","flags":[],"actor_side":"b","elapsed_ms":69095,"occurred_at":"2026-12-08T21:06:01.768+00:00"},{"id":"5e549365-28e4-421f-90ba-623041b2241e","rung":"attacker","flags":[],"actor_side":"b","elapsed_ms":99521,"occurred_at":"2026-12-08T21:06:32.194+00:00"},{"id":"bc108c2c-c6d6-466c-b78b-9a06a827e186","rung":"attacker","flags":[],"actor_side":"b","elapsed_ms":119609,"occurred_at":"2026-12-08T21:06:52.282+00:00"},{"id":"246a0212-d3c5-4b88-a3f5-3dd286857762","rung":"attacker","flags":[],"actor_side":"b","elapsed_ms":166765,"occurred_at":"2026-12-08T21:07:39.438+00:00"},{"id":"57ac7f19-555c-4046-bcd7-675547235264","rung":"goalie","flags":[],"actor_side":"b","elapsed_ms":179902,"occurred_at":"2026-12-08T21:07:52.575+00:00"},{"id":"3e4e0bfc-aa3c-499c-a2a4-62454971d75a","rung":"goalie","flags":[],"actor_side":"b","elapsed_ms":185752,"occurred_at":"2026-12-08T21:07:58.425+00:00"},{"id":"c11e5fe3-bcaa-4553-90b5-5995cd69bec6","rung":"attacker","flags":[],"actor_side":"a","elapsed_ms":196347,"occurred_at":"2026-12-08T21:08:09.02+00:00"},{"id":"577c129e-3643-4966-8e1c-27ce28c8c785","rung":"defender","flags":["own_goal"],"actor_side":"b","elapsed_ms":207991,"occurred_at":"2026-12-08T21:08:20.664+00:00"},{"id":"a77aeceb-11c4-497e-b7f6-42f03ede3afd","rung":"attacker","flags":["own_goal"],"actor_side":"b","elapsed_ms":265964,"occurred_at":"2026-12-08T21:09:18.637+00:00"},{"id":"87176fba-664c-4fdb-b9b3-e9910ae4e6da","rung":"attacker","flags":[],"actor_side":"b","elapsed_ms":281967,"occurred_at":"2026-12-08T21:09:34.64+00:00"},{"id":"b3f95f4f-906f-40c6-8538-15a43e4b8955","rung":"goalie","flags":[],"actor_side":"a","elapsed_ms":330274,"occurred_at":"2026-12-08T21:10:22.947+00:00"},{"id":"af32c2aa-d3a7-42e6-8b1a-09c8212860f6","rung":"middle","flags":[],"actor_side":"b","elapsed_ms":425272,"occurred_at":"2026-12-08T21:11:57.945+00:00"},{"id":"533f8482-c483-4df6-a1cb-50a1f55c9cb7","rung":"attacker","flags":[],"actor_side":"b","elapsed_ms":468045,"occurred_at":"2026-12-08T21:12:40.718+00:00"}],"revision":1,"tournament":{"a":"8303a652-69d0-41b6-82db-88a21338143e","b":"3860fa3a-3549-4a32-b6dd-537fc1552b07","id":"27575ccc-0d5e-40a3-83ba-ed52de648873","match":"W1-1","start":{"a":0,"b":0},"number":1}},{"id":"e8949592-c911-48d9-838d-b2f972fdafc9","started_at":"2026-12-08T21:13:14.637+00:00","ended_at":"2026-12-08T21:20:36.028+00:00","rivalry_id":"91963893-328c-4c96-8b4c-36f64744cc4d","goals":[{"id":"aad16027-0230-4c65-841f-eb3b4feab927","rung":"attacker","flags":[],"actor_side":"a","elapsed_ms":18740,"occurred_at":"2026-12-08T21:13:33.377+00:00"},{"id":"de330648-e283-47db-975d-ef17ed6669e0","rung":"goalie","flags":[],"actor_side":"b","elapsed_ms":64962,"occurred_at":"2026-12-08T21:14:19.599+00:00"},{"id":"cb09e357-2192-4e35-b4fa-d9b7f51e3352","rung":"middle","flags":[],"actor_side":"a","elapsed_ms":73680,"occurred_at":"2026-12-08T21:14:28.317+00:00"},{"id":"2b3d849a-3b5c-4449-8fb9-4ddf38db6102","rung":"attacker","flags":["dunk"],"actor_side":"a","elapsed_ms":106519,"occurred_at":"2026-12-08T21:15:01.156+00:00"},{"id":"21004997-01e8-4e1a-9771-c27a50a72479","rung":"middle","flags":[],"actor_side":"b","elapsed_ms":116088,"occurred_at":"2026-12-08T21:15:10.725+00:00"},{"id":"b6620f98-1892-4f7c-97ce-78785eeaa66c","rung":"goalie","flags":[],"actor_side":"b","elapsed_ms":131373,"occurred_at":"2026-12-08T21:15:26.01+00:00"},{"id":"a23dabe0-99a1-4f61-83e2-71968299fda6","rung":"goalie","flags":[],"actor_side":"b","elapsed_ms":158412,"occurred_at":"2026-12-08T21:15:53.049+00:00"},{"id":"d4814a0c-6156-4845-a4ec-671412eab549","rung":"attacker","flags":[],"actor_side":"a","elapsed_ms":183036,"occurred_at":"2026-12-08T21:16:17.673+00:00"},{"id":"011f0b0e-5e1b-4c0f-aa66-bf29fdc88af1","rung":"defender","flags":[],"actor_side":"b","elapsed_ms":193847,"occurred_at":"2026-12-08T21:16:28.484+00:00"},{"id":"65fd0743-501d-4d0f-b584-86335fea61fd","rung":"attacker","flags":["dunk"],"actor_side":"b","elapsed_ms":224573,"occurred_at":"2026-12-08T21:16:59.21+00:00"},{"id":"c0783d8d-b060-48ac-946d-e80d6d3ca35a","rung":"attacker","flags":[],"actor_side":"b","elapsed_ms":253161,"occurred_at":"2026-12-08T21:17:27.798+00:00"},{"id":"5ee22cfd-c820-4bd1-99b4-f6c80ed6d340","rung":"goalie","flags":[],"actor_side":"a","elapsed_ms":293103,"occurred_at":"2026-12-08T21:18:07.74+00:00"},{"id":"d1f29af2-6daf-423a-bac2-dc37955d283a","rung":"attacker","flags":[],"actor_side":"b","elapsed_ms":332908,"occurred_at":"2026-12-08T21:18:47.545+00:00"},{"id":"4cb07c13-3845-4dd2-bb34-314d3b3e9e03","rung":"goalie","flags":[],"actor_side":"b","elapsed_ms":344111,"occurred_at":"2026-12-08T21:18:58.748+00:00"},{"id":"2c827f70-2567-49f5-93b5-4a484b7e7832","rung":"goalie","flags":[],"actor_side":"a","elapsed_ms":411872,"occurred_at":"2026-12-08T21:20:06.509+00:00"},{"id":"4773c88e-ea08-43de-94e1-9027a06ce4c0","rung":"middle","flags":[],"actor_side":"b","elapsed_ms":433309,"occurred_at":"2026-12-08T21:20:27.946+00:00"}],"revision":1}]} as Data
}
function useDataStore() {
  const [data, setData] = useState<Data>({ rivalries: [], games: [] }),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [errorKind,setErrorKind]=useState<'refresh'|'save'>('refresh'),[hasLoaded,setHasLoaded]=useState(false),[refreshing,setRefreshing]=useState(false);
  const repo = useRef<Repository | null>(null),
    locked = useRef(false),
    generation = useRef(0);
  const getRepo = useCallback(() => {
    if (!repo.current)
      repo.current = cloudConfigured
        ? createCloudRepository()
        : new LocalRepository(localStorage,previewSeed());
    return repo.current;
  }, []);
  const pendingRead=useRef<Promise<void>|null>(null),lastAttempt=useRef(0),failures=useRef(0),currentData=useRef(data);
  currentData.current=data;
  const refresh = useCallback(():Promise<void> => {
    if (locked.current) return Promise.resolve();
    if (pendingRead.current) return pendingRead.current;
    const gen=++generation.current;lastAttempt.current=Date.now();setRefreshing(true);
    const work=Promise.resolve().then(async()=>{
      try {
        const d=await getRepo().load();failures.current=0;
        if(gen===generation.current){setData(d);setHasLoaded(true);setError('');}
      } catch(e) {
        failures.current++;
        if(gen===generation.current){setErrorKind('refresh');setError(e instanceof Error?e.message:'Could not load scores.');}
      } finally {
        if(gen===generation.current){setLoading(false);setRefreshing(false);}
        pendingRead.current=null;
      }
    });
    pendingRead.current=work;return work;
  },[getRepo]);
  useEffect(()=>{
    const available=()=>!document.hidden&&navigator.onLine!==false;
    if(available())void refresh();
    const id=window.setInterval(()=>{
      const delay=refreshDelay({live:currentData.current.games.some(g=>!g.ended_at&&!g.deleted_at),gamePage:/^\/(game|watch)\//.test(window.location.pathname),failures:failures.current});
      if(available()&&Date.now()-lastAttempt.current>=delay)void refresh();
    },1000);
    const onFocus=()=>{if(available())void refresh();};
    const onStorage=(event:StorageEvent)=>{if((event.key===STORAGE_KEY||event.key==null)&&available())void refresh();};
    window.addEventListener('focus',onFocus);window.addEventListener('online',onFocus);
    window.addEventListener('storage',onStorage);document.addEventListener('visibilitychange',onFocus);
    return ()=>{clearInterval(id);window.removeEventListener('focus',onFocus);window.removeEventListener('online',onFocus);window.removeEventListener('storage',onStorage);document.removeEventListener('visibilitychange',onFocus);};
  },[refresh]);
  async function mutate<T>(
    fn: (repo: Repository) => Promise<T>,
    apply: (old: Data, result: T) => Data,
  ): Promise<T> {
    if (locked.current) throw new Error("A save is already in progress.");
    locked.current = true;
    generation.current++;
    setBusy(true);setRefreshing(false);
    setError("");
    try {
      const result = await fn(getRepo());
      setData((old) => apply(old, result));
      return result;
    } catch (e) {
      setErrorKind('save');setError(e instanceof Error ? e.message : "Could not save.");
      try {
        setData(await getRepo().load({fresh:true}));
      } catch {
        /* Keep existing data and original error. */
      }
      throw e;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const loadBacklog = useCallback(() => getRepo().loadBacklog(), [getRepo]);
  async function backlogMutation(fn: (r: Repository) => Promise<void>) {
    return mutate(async r => {await fn(r); return r.load({fresh:true});}, (_old, next) => next);
  }
  return {
    ...data,
    allGames:data.games,
    games:useMemo(()=>data.games.filter(eligible),[data.games]),
    attachGame:(request:Attachment)=>backlogMutation(async r=>{
      if(!r.attachGame)throw Error('Tournament storage unavailable');
      await r.attachGame(request);
    }),
    saveTournament:(t:Tournament)=>backlogMutation(async r=>{if(!r.saveTournament)throw Error('Tournament storage unavailable');await r.saveTournament(t)}),
    deleteTournament:(t:Tournament)=>backlogMutation(async r=>{if(!r.deleteTournament)throw Error('Tournament deletion unavailable');await r.deleteTournament(t)}),
    loadBacklog,
    restoreGame: (g:Game) => backlogMutation(r => r.restoreGame(g)),
    purgeGame: (g:Game) => backlogMutation(r => r.purgeGame(g)),
    restoreRivalry: (rivalry:Rivalry, expected:Record<string,number>) => backlogMutation(r => r.restoreRivalry(rivalry, expected)),
    purgeRivalry: (rivalry:Rivalry, expected:Record<string,number>) => backlogMutation(r => r.purgeRivalry(rivalry, expected)),
    loading,
    busy,
    error,errorKind,hasLoaded,refreshing,
    cloud: cloudConfigured,
    refresh,
    updatePlayer:(player:Player,settings:PlayerSettings)=>backlogMutation(r=>r.updatePlayer(player,settings)),
    updateAvailability:(player:Player,availability:AvailabilityDraft|null)=>backlogMutation(r=>r.updateAvailability(player,availability)),
    updateScoutingOverride:(player:Player,override:ScoutingOverride|null)=>backlogMutation(r=>r.updateScoutingOverride(player,override)),
    updateRecordChoice:(choice:import('./scorigamiDiscoveries').RecordChoice)=>backlogMutation(r=>r.updateRecordChoice(choice)),
    updateWeeklySettings:(settings:import('./weeklyFeature').WeeklySettings)=>backlogMutation(r=>r.updateWeeklySettings(settings)),
    createPlayer:(name:string)=>mutate(r=>r.createPlayer(name),(d,p)=>({...d,players:[...(d.players??[]),p]})),
    createTeamRivalry:(a:string[],b:string[])=>mutate(async repo=>{
      try { return {rivalry:await repo.createTeamRivalry(a,b),snapshot:null as Data|null}; }
      catch (error) {
        // Another device may have created the same matchup, or its save response was lost.
        const key=rosterKey(a.map(id=>({id})),b.map(id=>({id})));
        const fresh=await repo.load({fresh:true}).catch(()=>null);
        const existing=fresh?.rivalries.find(r=>!r.deleted_at&&rosterKey(sidePlayers(r,'a'),sidePlayers(r,'b'))===key);
        if(existing)return {rivalry:existing,snapshot:fresh};
        throw error;
      }
    },(d,{rivalry,snapshot})=>snapshot??({...d,rivalries:[...d.rivalries.filter(old=>old.id!==rivalry.id),rivalry]})).then(result=>result.rivalry),
    createRivalry: (a: string, b: string) =>
      mutate(
        (r) => r.createRivalry(a, b),
        (d, r) => ({ ...d, rivalries: [...d.rivalries, r] }),
      ),
    saveGame: (g: Game, options?: SaveGameOptions) =>
      g.tournament&&cloudConfigured
        ? mutate(async r=>{const saved=await r.saveGame(g,options);return {saved,snapshot:await r.load({fresh:true})}},(_old,result)=>result.snapshot).then(result=>result.saved)
        : mutate(
        (r) => {
          const rivalry=data.rivalries.find(r=>r.id===g.rivalry_id);
          return r.saveGame(g.revision===0&&rivalry&&!g.lineup?{...g,lineup:defaultLineup(rivalry)}:g, options);
        },
        (d, s) => ({
          ...d,
          games: [...d.games.filter((x) => x.id !== s.id), s],
        }),
      ),
    setGamePaused: (g: Game, paused: boolean) => mutate(r=>r.setGamePaused(g,paused),(d,s)=>({...d,games:d.games.map(x=>x.id===s.id?s:x)})),
    discardGame: (g: Game) => g.tournament&&cloudConfigured?backlogMutation(r=>r.discardGame(g)).then(()=>undefined):
      mutate(
        (r) => r.discardGame(g),
        (d) => ({ ...d, games: d.games.filter((x) => x.id !== g.id) }),
      ),
    deleteGame:(g:Game)=>mutate(r=>r.deleteGame(g),d=>({...d,games:d.games.filter(x=>x.id!==g.id)})),
    deleteRivalry:(id:string,expectedGames:Record<string,number>)=>mutate(r=>r.deleteRivalry(id,expectedGames),d=>({...d,rivalries:d.rivalries.filter(r=>r.id!==id),games:d.games.filter(g=>g.rivalry_id!==id)})),
    clearDemo: () =>
      mutate(
        async (r) => {
          const seed=previewSeed()??{rivalries:[],games:[]};
          if (r instanceof LocalRepository) await r.clear(seed);
          return seed;
        },
        (_old,next) => next,
      ),
  };
}
const Context = createContext<ReturnType<typeof useDataStore> | null>(null);
export function StoreProvider({ children }: { children: ReactNode }) {
  const store = useDataStore();
  const profile=useProfile();
  useEffect(()=>{
    const player=store.players?.find(p=>p.name.trim().toLowerCase()===profile);
    if(player&&profile!==player.id)selectProfile(player.id);
  },[profile,store.players]);
  return <Context.Provider value={store}><PlayerAppearanceContext.Provider value={store.players??[]}>{children}</PlayerAppearanceContext.Provider></Context.Provider>;
}
export function useStore() {
  const context = useContext(Context);
  if (!context) throw new Error("Store provider missing");
  return context;
}
