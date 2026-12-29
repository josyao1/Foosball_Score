import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { AtSign, Bold, Italic, Underline, Check, ChevronDown, Send, Smile, Link2, Swords } from 'lucide-react';
import { forumMarks, toggleMark, type ForumMark } from '../lib/forumFormatting';
import { COMMENT_EMOJIS, emojiBody } from '../lib/commentEmojis';
import { openProfilePicker } from '../lib/profile';
import { postLimit, topics, type Topic, type Post, type Draft, type Match, type Details } from '../lib/forum';
import { Dialog } from './Dialog';
import { GamePicker } from './ForumFilm';
import type { Player } from '../lib/types';
import { PlayerJersey } from './PlayerJersey';
import { CommentEmoji } from './CommentEmoji';

const formats = [
  {label:'Bold',key:'b',Icon:Bold},
  {label:'Italic',key:'i',Icon:Italic},
  {label:'Underline',key:'u',Icon:Underline},
] as const;

type Props = {
  author?:Player; players:Player[]; send:(input:Draft)=>Promise<void>;
  editing?:Post & Details; moderatorId?:string|null; matches?:Match[]; initialTopic?:Topic; lockTopic?:boolean; threadId?:string; mention?:string; close?:()=>void;
};

export function ForumComposer({author,players,send,threadId,mention,close,editing,moderatorId,matches=[],lockTopic=false,initialTopic='Discussion'}:Props) {
  const [topic,setTopic] = useState<Topic>(editing?.topic??initialTopic);
  const [title,setTitle] = useState(editing?.title??'');
  const [attach,setAttach] = useState(!!editing?.gameId);
  const [selection,setSelection] = useState<Pick<Details,'gameId'|'goalId'>>({gameId:editing?.gameId,goalId:editing?.goalId});
  const [link,setLink] = useState(!!editing?.clip);
  const [clip,setClip] = useState(editing?.clip??'');
  const max = threadId ? 500 : postLimit;
  const [body,setBody] = useState(editing?.body??(mention ? '@'+mention+' ' : ''));
  const [at,setAt] = useState<{start:number;end:number}|null>(null);
  const [smile,setSmile] = useState(false);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const editor = useRef<HTMLTextAreaElement>(null);
  const range = useRef<[number,number] | null>(null);
  const attempt = useRef<{key:string;id:string}|null>(null);
  const pending = useRef(false);
  const count = [...body].length;
  const changed = !editing || body.trim()!==editing.body || title.trim()!==(editing.title??'') ||
    clip.trim()!==(editing.clip??'') || (selection.gameId??null)!==(editing.gameId??null) ||
    (selection.goalId??null)!==(editing.goalId??null) || (!threadId && topic!==(editing.topic??'Discussion'));
  const valid = changed && !!(body.trim() || title.trim()) && count<=max;
  const label = editing ? 'Save' : threadId ? 'Reply' : 'Post';
  const query = at && body.slice(at.start+1,at.end).toLowerCase();
  const choices = query===null ? [] : players.filter(p=>p.name.toLowerCase().startsWith(query));

  useLayoutEffect(()=>{
    const input = editor.current;
    if (input && threadId) input.setSelectionRange(input.value.length,input.value.length);
  },[threadId]);

  useLayoutEffect(()=>{
    if (!range.current || !editor.current) return;
    editor.current.focus();
    editor.current.setSelectionRange(...range.current);
    range.current=null;
  },[body]);

  function format(mark:ForumMark) {
    const input = editor.current!;
    const next = toggleMark(body,input.selectionStart,input.selectionEnd,mark);
    range.current=[next.start,next.end];
    setBody(next.text);
    setAt(null);
    setSmile(false);
  }

  function track(input:HTMLTextAreaElement) {
    const end = input.selectionStart;
    const before = input.value.slice(0,end);
    const match = before.match(/(?:^|[\s(*+])@([^@\n]*)$/);
    setAt(match && input.selectionEnd===end ? {start:before.lastIndexOf('@'),end} : null);
    setSmile(false);
  }

  function insert(token:string, replace=false) {
    const input = editor.current!;
    const start = replace && at ? at.start : input.selectionStart;
    const end = replace && at ? at.end : input.selectionEnd;
    const prefix = body.slice(0,start);
    const pad = prefix && !/[\s(*+]$/.test(prefix) ? ' ' : '';
    const before = prefix+pad+token;
    const text = before+body.slice(end);
    range.current=[before.length,before.length];
    setBody(text);
    setAt(token==='@' ? {start:before.length-1,end:before.length} : null);
    setSmile(false);
    input.focus();
  }

  async function submit(event:FormEvent) {
    event.preventDefault();
    if (!author) return openProfilePicker();
    if (editing && author.id!==editing.authorId && (threadId || author.id!==moderatorId)) return;
    if (pending.current || !valid) return;
    pending.current = true;
    setSaving(true);
    setError('');
    try {
      // An interrupted write can be retried with the same id.
      const fields = {authorId:author.id,threadId:threadId??null,body,
        ...(!threadId && {title,topic,...selection,clip:clip.trim()})};
      if (editing) {
        await send({...fields,id:editing.id,revision:editing.revision??1});
      } else {
        const key = JSON.stringify(fields);
        if (attempt.current?.key!==key) attempt.current = {key,id:crypto.randomUUID()};
        await send({...fields,id:attempt.current.id});
      }
      attempt.current = null;
      setBody(''); setSmile(false); setAt(null);
      setTitle(''); setSelection({}); setAttach(false); setClip(''); setLink(false);
      close?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t post. Try again.');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  const form = <form className={'forum-composer'+(threadId?' is-reply':'')+(editing?' is-editing':'')} onSubmit={submit}
    onKeyDown={e=>{if(e.key==='Escape' && (at || smile)){e.preventDefault();setAt(null);setSmile(false);}}}>
    {!threadId && <>
      <div className="forum-topics" role="group" aria-label="Post category">
        {topics.filter(t=>!lockTopic||t===initialTopic).map(t=><button key={t} type="button" aria-pressed={topic===t} disabled={saving}
          onClick={()=>setTopic(t)}>{t}</button>)}
      </div>
      <input className="forum-title-input" aria-label="Post title" placeholder="Title" maxLength={140}
        disabled={saving} value={title} onChange={e=>setTitle(e.target.value)}/>
    </>}
    <textarea ref={editor} autoFocus={!!threadId || !!editing} disabled={saving}
      aria-label={editing?(threadId?'Edit reply':'Edit post'):threadId?'Write a reply':'Start a discussion'} placeholder={threadId?'Write a reply…':topic==='Film study'?'What did you notice?':'Write your post…'}
      value={body} rows={threadId?2:4} onChange={e=>{setBody(e.target.value);track(e.target);}}
      onClick={e=>track(e.currentTarget)}
      onKeyDown={e=>{
        if(e.nativeEvent.isComposing) return;
        if((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
          const item = formats.find(f=>f.key===e.key.toLowerCase());
          if(item){e.preventDefault();format(forumMarks[item.label]);return;}
        }
        if(e.key==='Enter' && (e.metaKey||e.ctrlKey)){void submit(e);}
        else if(e.key==='Enter' && choices.length===1){e.preventDefault();insert('@'+choices[0].name+' ',true);}
      }}/>
    <fieldset className="film-tools" disabled={saving}>
      <div className="forum-edit-tools">
        <div role="group" aria-label="Text formatting">
          {formats.map(({label,Icon,key})=><button key={label} type="button" title={label} aria-label={label}
            aria-keyshortcuts={'Meta+'+key+' Control+'+key}
            onMouseDown={e=>e.preventDefault()} onClick={()=>format(forumMarks[label])}><Icon size={17}/></button>)}
          <button type="button" aria-label="Mention a player" aria-expanded={!!choices.length}
            onClick={()=>choices.length ? setAt(null) : insert('@')}><AtSign size={19}/></button>
          <button type="button" aria-label="Insert emote" aria-expanded={smile}
            onClick={()=>{setSmile(!smile);setAt(null);}}><Smile size={20}/></button>
        </div>
        {!threadId && <div className="forum-attachments">
        <button type="button" title={selection.gameId?'Remove game':'Attach game'} aria-label={selection.gameId?'Remove game':'Attach game'} aria-expanded={attach} onClick={()=>{setAttach(!attach);setSelection({});}}>
          <Swords size={17}/><span>{selection.gameId?'Remove game':'Attach game'}</span></button>
        <button type="button" title="Video link" aria-expanded={link} onClick={()=>{setLink(!link);setClip('');}}>
          <Link2 size={17}/><span>Video link</span></button>
        </div>}
      </div>
      {attach && <GamePicker matches={matches} value={selection} choose={setSelection}/>}
      {link && <input aria-label="Video link" type="url" placeholder="https://…" maxLength={2048}
        value={clip} onChange={e=>setClip(e.target.value)}/>}
    </fieldset>
    {choices.length>0 && <div className="forum-options" role="group" aria-label="Player mentions">
      {choices.map(p=><button type="button" key={p.id} disabled={saving}
        onClick={()=>insert('@'+p.name+' ',true)}><PlayerJersey name={p.name} decorative/>{p.name}</button>)}
    </div>}
    {smile && <div className="forum-options emotes" role="group" aria-label="Emotes">
      {COMMENT_EMOJIS.filter(e=>e.enabled).map(e=><button type="button" disabled={saving} key={e.id}
        title={emojiBody(e.id)} aria-label={e.label} onClick={()=>insert(emojiBody(e.id)+' ')}>
        <CommentEmoji id={e.id} size={32} decorative/>
      </button>)}
    </div>}
    <div className="forum-tools">
      {!editing && <button type="button" className="forum-identity" onClick={openProfilePicker} disabled={saving}
        aria-label={author?'Posting as '+author.name+', change profile':'Choose profile'}>
        {author ? <><PlayerJersey name={author.name} decorative/><strong>{author.name}</strong></> : 'Choose profile'}
        <ChevronDown size={14}/>
      </button>}
      {close && <button type="button" disabled={saving} onClick={close}>Cancel</button>}
      <button className="button primary" type="submit" disabled={saving||!valid}>
        {editing?<Check size={15}/>:<Send size={15}/>}{saving?(editing?'Saving…':'Sending…'):label}
      </button>
    </div>
    {count>=max-50 && <small aria-live="polite">{count}/{max}</small>}
    {error && <p role="alert">{error}</p>}
  </form>;
  if (threadId || editing || !close) return form;
  return <Dialog className="forum-write" title="New post" onClose={close} dismissible={!saving}>
    {form}
  </Dialog>;
}
