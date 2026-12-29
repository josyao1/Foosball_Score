import { useLayoutEffect, useRef, useState, type ComponentType } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, ChevronRight, ListOrdered, Plus, Shuffle, SlidersHorizontal, User, Users } from "lucide-react";
import { SegmentedSwitch } from "./SegmentedSwitch";
import { TournamentSeedList } from "./TournamentSeedList";
import { Dialog } from "./Dialog";
import { DoublesSetup, Jerseys } from "./DoublesSetup";
import { members, pair } from "../lib/doubles";
import { qualifiedStandings } from "../lib/elo";
import { startingElo, type HybridEloFit } from "../lib/hybridElo";
import { activeAvailability, useAvailabilityDate } from "../lib/playerAvailability";
import { useStore } from "../lib/store";
import { bracket, roundLabel, type Tournament, type Entry, type Match } from "../lib/tournaments";
import { TournamentStart } from "./TournamentStart";
import { isTournamentScheduled, localDateTime } from "../lib/tournamentSchedule";
import { seedEntries, eloSeedDescription, type Seeding } from "../lib/tournamentSeeding";
import { useElo } from "../lib/useElo";
import { saveTournamentSlackDefault, tournamentSlackDefault } from "../lib/useGameSlackChoice";
import { leagueWeek } from "../lib/weeklyFeature";
import { dateFormatter } from "../lib/time";
import { playerDivision } from "../lib/divisions";

const weekDate = dateFormatter({ month: "short", day: "numeric" });
const lengths = [1,3,5,7] as const;
const methods: readonly Seeding[] = ["Elo","Random","Manual"];

function drawByes(n: number) {
  return n < 2 ? 0 : 2 ** Math.ceil(Math.log2(n)) - n;
}
export function ScheduledStart({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label>
      Scheduled start
      <input type="datetime-local" value={value} onInput={(e) => onChange(e.currentTarget.value)} />
      <small>Local time · {Intl.DateTimeFormat().resolvedOptions().timeZone}</small>
    </label>
  );
}

type Step = "settings" | "pair" | "review";
type DrawSettings = Pick<Tournament, "entries" | "seeding" | "rounds" | "pairing" | "doubles">;

export function TournamentSetup({initial, close, Draw}:{
  initial?: Tournament;
  close: () => void;
  Draw: ComponentType<{t:Tournament; matches:Match[]}>;
}) {
  const s = useStore();
  const nav = useNavigate();
  const today = useAvailabilityDate();
  const promotedId=s.players?.find(p=>p.seasonOnePromoted)?.id;
  const league = useElo("all");
  const team = useElo("team");
  const ranked = new Set(qualifiedStandings(league.rows).filter(row => row.rank !== null).map(row => row.player.id));
  const out = new Set((s.players ?? []).filter(p => activeAvailability(p.availability, today)).map(p => p.id));
  const ratings = new Map(league.rows.map(row => [row.player.id, row.rating]));
  const teamRatings = new Map(team.rows.map(row => [row.player.id, row.rating]));
  // A manual addition can have Team Elo without qualifying for the public standings.
  const fit: typeof team.fit & Partial<Pick<HybridEloFit,"ratings">> = team.fit;
  for (const [id,rating] of Object.entries(fit?.ratings ?? {})) teamRatings.set(id,rating);
  const roster: Entry[] = (s.players ?? []).map(({id,name}) => ({
    id, name, rating: ratings.get(id) ?? startingElo(id), penalty: 0,
  })).sort((a,b) => b.rating - a.rating || a.name.localeCompare(b.name));
  const eligible = (p:Entry) => ranked.has(p.id) && !out.has(p.id);
  const defaults = roster.filter(eligible);
  const picks = [...defaults,...roster.filter(p => !eligible(p))];
  const teamPlayer = (p: Entry) => ({...p, rating: teamRatings.get(p.id) ?? startingElo(p.id)});
  function refreshTeam(entry: Entry): Entry {
    if (!entry.members) return entry;
    const a = teamPlayer(entry.members[0]), b = teamPlayer(entry.members[1]);
    return {...entry, members:[a,b], rating:a.rating + b.rating};
  }

  const [t,set] = useState<Tournament>(() => initial
    ? {...initial, entries:initial.entries.map(refreshTeam)}
    : {id:crypto.randomUUID(), revision:0, name:"Week of " + weekDate(leagueWeek(Date.now()).start), created:new Date().toISOString(),
       entries:seedEntries(defaults,"Elo",Math.random,Date.now(),promotedId), seeding:"Elo", double:false, best:1, rounds:{}, forfeits:{}});
  const [pool,setPool] = useState<Entry[]>(() => initial ? t.entries.flatMap(members) : []);
  const [step,setStep] = useState<Step>("settings");
  const [start,setStart] = useState(() => localDateTime(initial?.starts_at));
  const [scheduled,schedule] = useState(() => !!initial && isTournamentScheduled(initial));
  const scheduledTime = scheduled ? Date.parse(start) : NaN;
  const seedTime = scheduledTime>Date.now() ? scheduledTime : Date.now();
  const previousSeedTime = useRef(seedTime);
  const [notify,setNotify] = useState(() => tournamentSlackDefault(t.id));
  const [error,fail] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const [editor,edit] = useState<"seeds" | "rounds" | null>(null);
  const otherDraw = useRef<DrawSettings | null>(null);
  const doubles = !!t.doubles;
  const mode = t.seeding ?? "Manual";
  const selected = doubles ? pool : t.entries;
  const selectedIds = new Set(selected.map(p => p.id));
  const pairing = step === "pair";
  const review = step === "review";
  const count = t.entries.length;
  const size = doubles ? Math.floor(selected.length / 2) : selected.length;
  const series = Math.max(0,size-1) * (t.double ? 2 : 1);
  const byes = drawByes(size);
  const rosterError = selected.length < (doubles ? 4 : 2)
    ? doubles ? "Choose at least 4 players" : "Choose at least 2 players"
    : doubles && selected.length % 2 ? "Choose an even number of players" : "";
  const incomplete = doubles && pool.length !== count * 2;
  const draw = bracket(t,[]);
  // Use the same grouping as the draw, including the conditional reset game.
  const groups = [...new Set(draw.matches.map(m => m.group))];
  const rounds = groups.flatMap(group => [...new Set(draw.matches.filter(m=>m.group===group).map(m=>m.round))]);
  if (t.double) rounds.push("Final reset");
  const overrides = rounds.filter(round => t.rounds[round]);
  function setRound(round:string, best:number) {
    const settings = {...t.rounds};
    if (best) settings[round]=best;
    else delete settings[round];
    set({...t, rounds:settings});
  }

  useLayoutEffect(() => {
    const dialog = panel.current?.closest("dialog");
    if (dialog) {
      dialog.scrollTop = 0;
      dialog.focus({preventScroll:true});
    }
  },[step]);

  const lastPromotion=useRef(promotedId);
  // Recheck on schedule edits and at Pacific midnight, including a cached solo draw.
  // Leave a reviewed order alone unless a selected player actually changed divisions.
  useLayoutEffect(() => {
    const before=previousSeedTime.current;
    previousSeedTime.current=seedTime;
    const previousId=lastPromotion.current;
    lastPromotion.current=promotedId;
    function refresh(draft:DrawSettings) {
      if (draft.doubles || draft.seeding!=="Elo" ||
          !draft.entries.some(p=>playerDivision({name:p.name,seasonOnePromoted:p.id===previousId},before)!==playerDivision({name:p.name,seasonOnePromoted:p.id===promotedId},seedTime))) return draft;
      return {...draft, entries:seedEntries(draft.entries,"Elo",Math.random,seedTime,promotedId)};
    }
    if (otherDraw.current) otherDraw.current=refresh(otherDraw.current);
    const updated=refresh(t);
    if (updated!==t) set({...t,...updated});
  },[scheduledTime,today,promotedId]);

  function changeFormat(next: boolean) {
    if (next === doubles) return;
    const previous = otherDraw.current;
    otherDraw.current = {doubles, entries:t.entries, seeding:mode, rounds:t.rounds, pairing:t.pairing};
    if (next) setPool(selected.map(teamPlayer));
    // Switching straight back keeps the exact draw, including a manual shuffle.
    const draft = previous ?? (next
      ? {doubles:true, entries:[], pairing:"Manual" as const, seeding:"Random" as const, rounds:{}}
      : {doubles:false, entries:seedEntries(roster.filter(p => selectedIds.has(p.id)),"Elo",Math.random,seedTime,promotedId), pairing:undefined, seeding:"Elo" as const, rounds:{}});
    set({...t,...draft});
  }

  function entries(list:Entry[], method:Seeding = mode) {
    set({...t, entries:seedEntries(list,method,Math.random,seedTime,promotedId), seeding:method});
  }
  function select(list:Entry[]) {
    otherDraw.current = null;
    if (!doubles) return entries(list);
    const next = list.map(teamPlayer);
    setPool(next);
    const method = t.pairing ?? "Manual";
    const teams = method === "Manual"
      ? t.entries.filter(team => members(team).every(p => next.some(m => m.id === p.id)))
      : pair(next,method).map(team => t.entries.find(old => old.id === team.id) ?? team);
    if (method === "Manual" && mode === "Random") set({...t,entries:teams});
    else entries(teams);
  }
  function move(i:number,j:number) {
    if (i<0 || i>=count || j<0 || j>=count || i===j) return;
    const list = [...t.entries];
    list.splice(j,0,...list.splice(i,1));
    entries(list,"Manual");
  }
  function go(next:Step) {
    fail("");
    setStep(next);
  }
  function advance() {
    if (scheduled) {
      const date = new Date(start);
      if (!(date.getTime()>Date.now()) || localDateTime(date.toISOString()) !== start) {
        fail("Choose a future date and time or turn off scheduling.");
        return;
      }
      set({...t,starts_at:date.toISOString()});
    } else if (t.starts_at && (!initial || isTournamentScheduled(initial))) {
      set({...t,starts_at:undefined});
    }
    go(doubles && !pairing ? "pair" : "review");
  }
  async function save() {
    if (s.busy) return;
    if (scheduled && !isTournamentScheduled(t)) {
      fail("The start time has passed. Edit the schedule to continue.");
      return;
    }
    try {
      const activeRounds = Object.fromEntries(overrides.map(r=>[r,t.rounds[r]]));
      await s.saveTournament({...t,name:t.name.trim(),rounds:activeRounds});
      saveTournamentSlackDefault(t.id,notify);
      close();
      nav("/tournaments/"+t.id);
    } catch (e) { fail(String(e)); }
  }

  const seeding = <>
    <div className="cup-setting">
      <span>Seeding</span>
      <SegmentedSwitch label="Seeding" options={methods} value={mode} change={method=>entries(t.entries,method)}/>
    </div>
    <div className="cup-tools">
      <button disabled={count<2} onClick={()=>edit("seeds")}>
        <ListOrdered size={16}/>Seed order<ChevronRight size={14}/>
      </button>
      <button disabled={count<2} onClick={()=>edit("rounds")}>
        <SlidersHorizontal size={15}/>By round{overrides.length>0 && " · "+overrides.length}<ChevronRight size={14}/>
      </button>
    </div>
  </>;

  return <Dialog title={review?"Review draw":pairing?"Pair teams":initial?"Edit tournament":"New tournament"}
    className="cup-dialog" onClose={close} dismissible={!s.busy}>
    <div ref={panel} className="cup setup">
      {step==="settings" && <div className="cup-fields">
        <div className="cup-options">
          {!initial && <SegmentedSwitch primary label="Tournament type"
            options={["Solos","Doubles"]} value={doubles?"Doubles":"Solos"}
            change={v=>changeFormat(v==="Doubles")}
            render={v=><>{v==="Solos"?<User size={16}/>:<Users size={16}/>}{v}</>}/>}
          <label>Tournament name
            <input maxLength={80} value={t.name} onChange={e => set({...t,name:e.target.value})}/>
          </label>
          <div className="cup-rules">
            <div className="cup-setting">
              <span>Elimination</span>
              <SegmentedSwitch label="Elimination" options={["Single","Double"]} value={t.double?"Double":"Single"}
                change={v=>set({...t,double:v==="Double"})}/>
            </div>
            <div className="cup-setting">
              <span>Best of</span>
              <SegmentedSwitch label="Best of" options={lengths} value={t.best} change={best=>set({...t,best})}/>
            </div>
          </div>
          {!doubles && seeding}
          <div className="cup-extras">
            <label><input type="checkbox" checked={scheduled} onChange={e => {schedule(e.target.checked);fail("");}}/>Schedule for later</label>
            {scheduled && <ScheduledStart value={start} onChange={value => {setStart(value);fail("");}}/>}
            <label><input type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)}/>
              {import.meta.env.VITE_TOURNAMENT_SANDBOX==="yes"?"Preview Slack updates (nothing sent)":"Send scores to Slack"}
            </label>
          </div>
        </div>
        <section className="cup-roster">
          <div className="cup-row">
            <h3>Players · {selected.length}</h3>
            <button className="text-button" onClick={() => select(selected.length===roster.length?[]:[...selected,...roster.filter(p => !selectedIds.has(p.id))])}>
              {selected.length===roster.length?"Clear selection":"Select all"}
            </button>
          </div>
          <div className="cup-picks">
            {picks.map(p => {
              const checked = selectedIds.has(p.id);
              const status = out.has(p.id)?"Out":!ranked.has(p.id)?"Unranked":undefined;
              return <label key={p.id}>
                <input type="checkbox" aria-label={p.name} aria-description={status} checked={checked}
                  onChange={() => select(checked?selected.filter(x => x.id!==p.id):[...selected,p])}/>
                <Jerseys entry={p}/>
                <span>{p.name}{status && <small>{status}</small>}</span>
                <span aria-hidden="true" className="cup-pick-mark">{checked?<Check size={15}/>:<Plus size={15}/>}</span>
              </label>;
            })}
          </div>
          {roster.length < (doubles?4:2) && <Link to="/players">Add players</Link>}
        </section>
      </div>}
      {pairing && <>
        <DoublesSetup pool={pool} teams={t.entries} method={t.pairing??"Manual"}
          change={(teams,pairing) => {
            const keepOrder = pairing==="Manual" && mode==="Random" && teams.length<=count;
            set({...t,pairing,entries:keepOrder?teams:seedEntries(teams,mode)});
          }}>
          {!incomplete && <div className="cup-pair-settings">{seeding}</div>}
        </DoublesSetup>
      </>}
      {review && <>
        <div className="cup-review">
          <h3>{t.name.trim()}</h3>
          {scheduled && t.starts_at && <TournamentStart value={t.starts_at}/>}
          <small>{doubles?"Doubles":"Solos"} · {t.double?"Double":"Single"} elimination · Best of {t.best} · {mode} seeds{overrides.length>0 && " · "+overrides.map(r=>roundLabel(r)+" BO"+t.rounds[r]).join(", ")} · Slack {notify?"on":"off"}</small>
        </div>
        <Draw t={t} matches={draw.matches}/>
      </>}
      <footer className="cup-footer">
        {error && <p role="alert">{error}</p>}
        <div aria-live="polite">
          {rosterError || (pairing && incomplete ? `${pool.length - count * 2} unpaired` : null) || <><strong>{size} {doubles?"teams":"players"} · {series}{t.double?"–"+(series+1):""} series</strong>
            {byes>0 && <small>{byes} first-round {byes===1?"bye":"byes"}</small>}</>}
        </div>
        {step!=="settings" && <button className="button secondary" disabled={s.busy}
          onClick={() => go(review && doubles?"pair":"settings")}>{review && doubles?"Edit teams":"Edit settings"}</button>}
        {review ? <button className="button primary" disabled={s.busy} onClick={save}>
          {initial?"Save changes":scheduled?"Schedule tournament":"Start tournament"}
        </button> : <button className="button primary" disabled={!t.name.trim() || !!rosterError || (pairing && incomplete)} onClick={advance}>
          {doubles && !pairing?"Pair teams":"Review draw"}<ChevronRight size={16}/>
        </button>}
      </footer>
    </div>
    {editor && <Dialog title={editor==="seeds"?"Seed order":"Series by round"}
      className="cup-editor" onClose={()=>edit(null)}>
      <div className="cup">
        {editor==="seeds" ? <>
          <SegmentedSwitch label="Seed method" options={methods} value={mode} change={method=>entries(t.entries,method)}/>
          <small className="cup-seed-hint">{mode==="Elo" ? (doubles?"Higher combined Team Elo seeds first.":eloSeedDescription()) : "Drag a handle or use the arrows to reorder."}</small>
          <TournamentSeedList entries={t.entries} move={move}/>
        </> : <>
          <div className="cup-editor-tools">
            <small>Auto · Best of {t.best}</small>
            <button className="text-button" disabled={!overrides.length} onClick={()=>set({...t,rounds:{}})}>Reset all</button>
          </div>
          <div className="cup-rounds">
            {rounds.map(round=><div key={round}>
              <b>{roundLabel(round)}</b>
              <SegmentedSwitch label={roundLabel(round)} options={[0,...lengths]} value={t.rounds[round] ?? 0}
                render={n=>n || "Auto"} change={n=>setRound(round,n)}/>
            </div>)}
          </div>
        </>}
        <footer className="cup-footer">
          {editor==="seeds" && mode!=="Manual" && !(doubles && mode==="Elo") &&
            <button className="text-button" onClick={()=>entries(t.entries)}><Shuffle size={15}/>Shuffle again</button>}
          <button className="button primary" onClick={e=>e.currentTarget.closest("dialog")!.close()}>Done</button>
        </footer>
      </div>
    </Dialog>}
  </Dialog>;
}
