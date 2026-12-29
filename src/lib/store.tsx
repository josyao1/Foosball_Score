import { isPlayoff, promotionView } from './promotion';
import type { TrainingAction } from './training';
import { backfillGame, prepareBackfill, type Backfill } from './backfill';
import {sampleLeague} from './tournamentPreview';
import type {Attachment} from './attachGame';
import { PlayerAppearanceContext } from './PlayerAppearanceContext';
import { useProfile, selectProfile, canSelectProfile } from './profile';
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
 return sampleLeague()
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
  // Only the retry notice needs a refreshing indicator. Ordinary unchanged
  // polls must not re-render every store consumer twice.
  const hasError = useRef(false);
  hasError.current = Boolean(error);
  const refresh = useCallback(():Promise<void> => {
    if (locked.current) return Promise.resolve();
    if (pendingRead.current) return pendingRead.current;
    const gen=++generation.current;lastAttempt.current=Date.now();if(hasError.current)setRefreshing(true);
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
    if(available() || !cloudConfigured)void refresh();
    else if (navigator.onLine === false) {setLoading(false);setError("Offline. Scores will refresh when you reconnect.");}
    const id=window.setInterval(()=>{
      const delay=refreshDelay({live:currentData.current.games.some(g=>!g.ended_at&&!g.deleted_at),gamePage:/^\/(game|watch)\//.test(window.location.pathname),failures:failures.current});
      if(available()&&Date.now()-lastAttempt.current>=delay)void refresh();
    },1000);
    // One tab activation can dispatch visibilitychange and focus in succession.
    // Always reconcile after a real absence or reconnect, even on a quick return.
    let lastActivation = -Infinity;
    const onFocus=()=>{
      if (!available() || (Date.now()-lastActivation<500 && !failures.current)) return;
      lastActivation=Date.now();
      void refresh();
    };
    const onVisibility=()=>{
      if(document.hidden) lastActivation = -Infinity;
      else onFocus();
    };
    const onOnline=()=>{if(available())void refresh();};
    const onStorage=(event:StorageEvent)=>{if((event.key===STORAGE_KEY||event.key==null)&&available())void refresh();};
    window.addEventListener('focus',onFocus);window.addEventListener('online',onOnline);
    window.addEventListener('storage',onStorage);document.addEventListener('visibilitychange',onVisibility);
    return ()=>{clearInterval(id);window.removeEventListener('focus',onFocus);window.removeEventListener('online',onOnline);window.removeEventListener('storage',onStorage);document.removeEventListener('visibilitychange',onVisibility);};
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
      if (!cloudConfigured) setHasLoaded(true);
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
    ...useMemo(()=>promotionView(data),[data]),
    loadTrainingNotes:useCallback((id:string,playerId?:string)=>getRepo().loadTrainingNotes(id,playerId),[getRepo]),
    saveTraining:(action:TrainingAction)=>mutate(r=>r.saveTraining(action),(d,saved)=>{
      const training=(d.training??[]).filter(s=>s.id!==action.id);
      if (saved) training.push(saved);
      return {...d,training};
    }),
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
    saveBackfill: (draft:Backfill) => mutate(async repo=>{
      // Check fresh history, including unrated games, before making any writes.
      let snapshot=await repo.load({fresh:true});
      const {game,rivalry}=prepareBackfill(draft,snapshot);
      let result=game;
      if(!rivalry.id) {
        const created=await repo.createTeamRivalry(draft.rosters.Black,draft.rosters.White);
        result=backfillGame(draft,created);
        snapshot={...snapshot,rivalries:[...snapshot.rivalries,created]};
      }
      const saved=await repo.saveGame(result,{notifySlack:false});
      return {snapshot,saved};
    },(_,{snapshot,saved})=>({...snapshot,games:[...snapshot.games,saved]})).then(({saved})=>saved),
    saveGame: (g: Game, options?: SaveGameOptions) =>
      g.tournament&&cloudConfigured
        ? mutate(async r=>{
            if (!r.saveTournamentGame) throw Error('Tournament storage unavailable');
            return r.saveTournamentGame(g,currentData.current,options);
          },(_old,result)=>result.snapshot).then(result=>result.saved)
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
    deleteGame:(g:Game)=>isPlayoff(g)?backlogMutation(r=>r.deleteGame(g)):mutate(r=>r.deleteGame(g),d=>({...d,games:d.games.filter(x=>x.id!==g.id)})),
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
    const player=store.players?.find(p=>p.id===profile||p.name.trim().toLowerCase()===profile);
    if(player&&!canSelectProfile(player))selectProfile(null);
    else if(player&&profile!==player.id)selectProfile(player.id);
  },[profile,store.players]);
  return <Context.Provider value={store}><PlayerAppearanceContext.Provider value={store.players??[]}>{children}</PlayerAppearanceContext.Provider></Context.Provider>;
}
export function useStore() {
  const context = useContext(Context);
  if (!context) throw new Error("Store provider missing");
  return context;
}
