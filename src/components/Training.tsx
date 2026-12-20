import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronRight, LockKeyhole, NotebookPen, Pause, Play, Timer } from 'lucide-react';
import { useStore } from '../lib/store';
import { activeAvailability } from '../lib/playerAvailability';
import { allPlayers, matchesProfile } from '../lib/participants';
import { useProfile } from '../lib/profile';
import { elapsedTraining, type TrainingAction, type TrainingNote, type TrainingSession } from '../lib/training';
import { clock } from '../lib/stats';
import { gameDate, gameTime } from '../lib/time';
import type { Player } from '../lib/types';
import { Dialog } from './Dialog';
import { PlayerJersey } from './PlayerJersey';
import './training.css';

function SessionClock({ session }: { session:TrainingSession }) {
  const [,tick] = useState(0);
  useEffect(()=>{
    if (session.ended_at || session.paused_at) return;
    const timer = setInterval(()=>tick(v=>v+1),1000);
    return ()=>clearInterval(timer);
  },[session.ended_at,session.paused_at]);
  return <strong>{clock(elapsedTraining(session))}</strong>;
}

export function ResumeTraining({playerId}:{playerId:string}) {
  const {training,players,rivalries}=useStore();
  const [opened,setOpened]=useState<string|null>(null);
  const active=training?.find(s=>!s.ended_at && s.players.includes(playerId));
  return <>
    {active && <button className="training-choice training-return" type="button" onClick={()=>setOpened(active.id)}>
      <Timer size={17} aria-hidden="true"/>Resume training
      {active.paused_at && <small>Paused</small>}
      <SessionClock session={active}/><ChevronRight size={17} aria-hidden="true"/>
    </button>}
    {opened && <TrainingDialog id={opened} players={allPlayers(rivalries,players)} onClose={()=>setOpened(null)}/>}
  </>;
}

export function TrainingOption({open}:{open:(id:string)=>void}) {
  const {training=[]} = useStore();
  const active = training.filter(s=>!s.ended_at);
  return <button className="training-choice" type="button" onClick={()=>open('')}>
    <NotebookPen size={19} aria-hidden="true"/>Training session
    {active.length>0 && <small>{active.length} active</small>}<ChevronRight size={17} aria-hidden="true"/>
  </button>;
}

export function TrainingDialog({id, players, onClose, back}:{
  id:string; players:Player[]; onClose:()=>void; back?:()=>void;
}) {
  const {training=[],busy,saveTraining}=useStore();
  const profile=useProfile();
  const [current,setCurrent]=useState(id);
  const session=training.find(s=>s.id===current);
  const viewer=players.find(p=>matchesProfile(p,profile))?.id;
  const member=!!viewer && !!session?.players.includes(viewer);
  const hidden=session?.members_only && !member;
  const [membersOnly,setMembersOnly]=useState(false);
  const [selected,setSelected]=useState(()=>players.filter(p=>matchesProfile(p,profile)&&!activeAvailability(p.availability)).map(p=>p.id));
  const [error,setError]=useState('');
  const draftKey='training-draft:'+current+':'+(viewer ?? 'guest');
  const [draft,setDraft]=useState({key:'',body:''});
  const body=draft.key===draftKey ? draft.body : '';
  function setBody(text:string) {
    setDraft({key:draftKey,body:text});
    try {
      if(text) sessionStorage.setItem(draftKey,text);
      else sessionStorage.removeItem(draftKey);
    } catch { /* Writing a note still works with storage disabled. */ }
  }
  useEffect(()=>{
    draftId.current='';
    if(!current || hidden || session?.ended_at) return;
    try { setDraft({key:draftKey,body:sessionStorage.getItem(draftKey) ?? ''}); } catch { /* No saved draft. */ }
  },[draftKey,current,hidden,session?.ended_at]);
  const [discard,setDiscard]=useState(false);
  const draftId=useRef('');
  const pending=useRef(false);
  const names=(s:TrainingSession)=>s.players.map(pid=>players.find(p=>p.id===pid)?.name ?? 'Unknown');
  const active=training.filter(s=>!s.ended_at);
  const taken=new Set(active.flatMap(s=>s.players));
  const roster=selected.filter(pid=>!taken.has(pid) && players.some(p=>p.id===pid));
  async function save(action:TrainingAction) {
    if (busy || pending.current) return;
    pending.current=true;
    setError('');
    try {
      const saved=await saveTraining({...action,playerId:viewer});
      if (!saved) { onClose(); return; }
      setCurrent(saved.id);
      if (action.kind==='note') { setBody(''); draftId.current=''; }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t save training. Please retry.');
    } finally {pending.current=false;}
  }
  const goBack=back && <button type="button" className="bench-back" disabled={busy} onClick={back}><ArrowLeft size={15}/>Back</button>;
  return <Dialog title="Training session" className="roster-dialog training-dialog" onClose={onClose} dismissible={!busy}>
    {!current ? <>
      <div className="bench-step">{goBack}<span>{roster.length} selected</span></div>
      {active.map(s=><button type="button" key={s.id} className="training-choice" onClick={()=>setCurrent(s.id)}>
        <Timer size={16}/><span>Open {names(s).join(', ')}</span><SessionClock session={s}/><ChevronRight size={16}/>
      </button>)}
      <div className="training-picks" role="group" aria-label="Training players">
        {players.map(p=><button key={p.id} type="button" disabled={busy || taken.has(p.id)}
          aria-pressed={roster.includes(p.id)} onClick={()=>setSelected(prev=>prev.includes(p.id)?prev.filter(pid=>pid!==p.id):[...prev,p.id])}>
          <PlayerJersey name={p.name} decorative/><span>{p.name}</span>
          {roster.includes(p.id) && <Check size={14} aria-hidden="true"/>}
        </button>)}
      </div>
      {!players.length && <p>Add a player on the Players page first.</p>}
      <div className="training-start-footer">
        {viewer && roster.includes(viewer) && <label className="training-privacy">
          <input type="checkbox" checked={membersOnly} disabled={busy} onChange={e=>setMembersOnly(e.target.checked)}/>
          Limit diary to session members
        </label>}
        <button type="button" className="button primary train-start" disabled={busy || !roster.length}
        onClick={()=>void save({kind:'start',players:roster,membersOnly:membersOnly && roster.includes(viewer ?? ''),id:crypto.randomUUID()})}><Play size={16}/>Start training</button></div>
    </> : !session ? <p>This session is no longer available.</p> : <>
      <div className="training-watch">
        <small>{session.ended_at ? "Finished" : session.paused_at ? "Paused" : "In progress"} · {gameDate(session.started_at)} · {gameTime(session.started_at)}</small>
        <SessionClock session={session}/>
        <div className="training-roster">{names(session).map((name,i)=><span key={session.players[i]}><PlayerJersey name={name} decorative/>{name}</span>)}</div>
      </div>
      {!session.ended_at && !hidden && <div className="training-actions">
        <button type="button" className="button secondary" disabled={busy} onClick={()=>void save({kind:session.paused_at?'resume':'pause',id:current})}>
          {session.paused_at?<><Play size={15}/>Resume</>:<><Pause size={15}/>Pause</>}
        </button>
        <button type="button" className="button primary" disabled={busy || !!body.trim()} onClick={()=>void save({kind:'finish',id:current})}><Check size={16}/>Finish session</button>
      </div>}
      <h3>Session diary
        {member ? <label className="training-privacy">
          <input type="checkbox" checked={!!session.members_only} disabled={busy}
            onChange={e=>void save({kind:'visibility',id:current,membersOnly:e.target.checked})}/>
          Members only
        </label> : !hidden && <small>Shared with the league</small>}
      </h3>
      {!session.ended_at && !hidden && <form className="training-compose" onSubmit={e=>{
        e.preventDefault();
        if (!body.trim()) return;
        draftId.current ||= crypto.randomUUID();
        void save({kind:'note',id:current,body:body.trim(),noteId:draftId.current});
      }}>
        <textarea aria-label="Diary entry" value={body} rows={2} maxLength={500} disabled={busy} placeholder="What did you work on?"
          onChange={e=>{draftId.current='';setBody(e.target.value);}}/>
        <button className="button secondary" disabled={busy || !body.trim()}>Add note</button>
      </form>}
      {hidden ? <p className="training-locked"><LockKeyhole size={15}/>Only session members can read this diary.</p>
        : <Diary key={draftKey} session={session} playerId={viewer}/>}
      {session.ended_at || hidden ? <button type="button" className="button secondary train-start" onClick={onClose}>Done</button>
        : !session.note_count && !body.trim() && <div className="training-discard">{discard
          ? <><button type="button" disabled={busy} onClick={()=>setDiscard(false)}>Keep training</button>
            <button type="button" disabled={busy} onClick={()=>void save({kind:'discard',id:current})}>Confirm discard</button></>
          : <button type="button" disabled={busy} onClick={()=>setDiscard(true)}>Discard session</button>}</div>}
    </>}
    {error && <p role="alert" className="form-error">{error}</p>}
  </Dialog>;
}

function Diary({session,playerId}:{session:TrainingSession;playerId?:string}) {
  const {loadTrainingNotes}=useStore();
  const [notes,setNotes]=useState<TrainingNote[]>([]);
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    if (!session.note_count) return;
    let closed=false;
    setFailed(false);
    loadTrainingNotes(session.id,playerId).then(rows=>{if(!closed)setNotes(rows);},()=>{if(!closed)setFailed(true);});
    return ()=>{closed=true;};
  },[loadTrainingNotes,session.id,session.note_count,playerId,retry]);
  if (failed) return <p role="alert">Couldn’t load notes. <button className="text-button" onClick={()=>setRetry(v=>v+1)}>Retry</button></p>;
  if (!session.note_count) return session.ended_at ? <p className="muted">No entries.</p> : null;
  if (!notes.length) return <p role="status">Loading notes…</p>;
  return <ol className="training-notes">{notes.slice().reverse().map((note,i)=>
    <li key={notes.length-i}><time>{clock(note.elapsed_ms)}</time><span>{note.body}</span></li>)}</ol>;
}

export function TrainingRow({session,players,open,showDate=false}:{
  session:TrainingSession;players:Player[];open:()=>void;showDate?:boolean;
}) {
  const stamp=session.ended_at ?? session.started_at;
  const duration=session.ended_at ? clock(elapsedTraining(session)) : session.paused_at ? 'Paused' : 'In progress';
  const names=players.map(p=>p.name).join(', ');
  return <button className="training-row" type="button" onClick={open}
    aria-label={['Training',names,gameDate(stamp),gameTime(stamp),duration].join(' · ')}>
    <time dateTime={stamp}>{showDate && <span>{gameDate(stamp)}</span>}<small>{gameTime(stamp)}</small></time>
    <span className="training-lineup">
      <span className="training-label"><NotebookPen size={14} aria-hidden="true"/>Training</span>
      {players.map(p=><span key={p.id} className="training-player"><PlayerJersey name={p.name} decorative/>{p.name}</span>)}
    </span>
    <span className="recent-result-meta"><span className="recent-result-duration"><Timer size={13}/>{duration}</span></span>
    <ChevronRight className="recent-result-arrow" size={16} aria-hidden="true"/>
  </button>;
}
