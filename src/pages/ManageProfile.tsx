import { useState, type CSSProperties, type FormEvent } from 'react';
import { Check, UserRound } from 'lucide-react';
import { BackLink } from '../components/PageHistory';
import { PlayerJersey } from '../components/PlayerJersey';
import { playerAppearance, validatePlayerSettings } from '../lib/playerAppearance';
import { AvailabilityDates } from '../components/AvailabilityDates';
import { plannedAvailability, AVAILABLE, useAvailabilityDate, validateAvailability } from '../lib/playerAvailability';
import { openProfilePicker, selectedPlayer, useProfile } from '../lib/profile';
import { useStore } from '../lib/store';
import type { AvailabilityDraft, Player } from '../lib/types';
import './manage-profile.css';

export function ManageProfile() {
  const {players=[],loading,error,refresh}=useStore();
  const player=selectedPlayer(players,useProfile());
  return <section className="manage-profile">
    <BackLink to="/profile">My profile</BackLink>
    <h1>Manage profile</h1>
    {player ? <ProfileEditor key={player.id} player={player}/> :
      loading ? <p role="status">Loading players…</p> :
      error ? <p role="alert">Couldn’t load players. <button className="text-button" onClick={()=>void refresh()}>Retry</button></p> :
      <button className="button primary" onClick={openProfilePicker}><UserRound size={17}/>Choose your player</button>}
  </section>;
}

type Team = {subtitle:string;letters:string};
type Edit<T> = {original: Player; value:T};

function ProfileEditor({player}:{player:Player}) {
  const {updatePlayer,updateAvailability,busy}=useStore();
  const today=useAvailabilityDate();
  // Keep the revision from the first edit for each independently saved field group.
  const [team,setTeam]=useState<Edit<Team>|null>(null);
  const [availability,setAvailability]=useState<Edit<AvailabilityDraft>|null>(null);
  const [saving,setSaving]=useState(false);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const original=playerAppearance(team?.original??player);
  const kit={...original,...team?.value};
  const savedStatus=plannedAvailability((availability?.original??player).availability,today)??AVAILABLE;
  const status=availability?.value??savedStatus;
  const out=status.status==='out';
  const teamChanged=kit.subtitle.trim()!==original.subtitle||kit.letters.trim()!==original.letters;
  const statusChanged=status.status!==savedStatus.status||out&&(
    status.startDate!==savedStatus.startDate||status.reason.trim()!==savedStatus.reason||status.returnDate!==savedStatus.returnDate);
  const dirty=teamChanged||statusChanged;
  function clearMessages() { setNotice('');setError(''); }
  function editTeam(patch:Partial<Team>) {
    clearMessages();
    setTeam({original:team?.original??player,value:{letters:kit.letters,subtitle:kit.subtitle,...patch}});
  }
  function editStatus(patch:Partial<AvailabilityDraft>) {
    clearMessages();
    setAvailability({original:availability?.original??player,value:{...status,...patch}});
  }
  function reset() { setTeam(null);setAvailability(null);clearMessages(); }
  async function save(event:FormEvent) {
    event.preventDefault();
    if(busy||saving||!dirty)return;
    clearMessages();
    setSaving(true);
    let savedTeam=false;
    try {
      const value=statusChanged?validateAvailability(status,today):null;
      if(team&&teamChanged){
        const settings=validatePlayerSettings({name:team.original.name,appearance:kit});
        await updatePlayer(team.original,settings);
        savedTeam=true;
        setTeam(null);
      }
      if(availability&&statusChanged)await updateAvailability(availability.original,value);
      reset();
      setNotice('Profile saved.');
    } catch(e) {
      setError((savedTeam?'Team saved. Availability couldn’t be confirmed. ':'')+
        (e instanceof Error?e.message:'Please try again.'));
    } finally { setSaving(false); }
  }
  return <form className="profile-editor" onSubmit={save} style={{'--shirt':kit.color} as CSSProperties}>
    <div className="profile-editor-preview">
      <PlayerJersey name={player.name} appearance={{...kit,letters:kit.letters.trim()}}/>
      <div><h2>{player.name}</h2>{kit.subtitle.trim()&&<span>{kit.subtitle.trim()}</span>}</div>
    </div>
    <fieldset disabled={saving||busy}>
      <div className="profile-editor-fields">
        <h2>Team details</h2>
        <label>Team<input value={kit.subtitle} maxLength={100} onChange={e=>editTeam({subtitle:e.target.value})} autoComplete="off"/></label>
        <label>Abbreviation<input value={kit.letters} required maxLength={6} autoCapitalize="characters"
          placeholder="1–6 letters" autoComplete="off" onChange={e=>editTeam({letters:e.target.value})}/></label>
      </div>
      <div className="profile-editor-status" role="group" aria-label="Availability">
        <strong>Availability</strong>
        <div>{(['available','out'] as const).map(option=>
          <button type="button" key={option} aria-pressed={status.status===option}
            onClick={()=>{if(option!==status.status)editStatus({status:option,startDate:status.startDate??today});}}>
            {status.status===option&&<Check size={14} aria-hidden="true"/>}{option==='out'?'Out':'Available'}
          </button>)}</div>
      </div>
      {out&&<div className="profile-editor-fields absence">
        <label>Status note<input maxLength={48} value={status.reason} placeholder="Optional" onChange={e=>editStatus({reason:e.target.value})}/></label>
        <AvailabilityDates draft={status} savedStart={savedStatus.startDate} today={today} update={editStatus}/>
      </div>}
      {error&&<p role="alert">{error}</p>}
      <footer>
        {notice&&<span role="status"><Check size={16}/>{notice}</span>}
        {dirty&&!saving&&<button type="button" className="text-button" onClick={reset}>Reset</button>}
        <button className="button primary" disabled={!dirty||saving||busy}>{saving?'Saving…':'Save changes'}</button>
      </footer>
    </fieldset>
  </form>;
}
