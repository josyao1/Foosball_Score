import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Ticket, Flag } from 'lucide-react';
import { divisionQualifiers } from '../lib/divisionRecords';
import { playerAppearance } from '../lib/playerAppearance';
import { availabilityDate, useAvailabilityDate } from '../lib/playerAvailability';
import { SEASON_ONE_DAY, SEASON_ONE_START, WRAPPED_HOME_DAYS } from '../lib/seasons';
import { useStore } from '../lib/store';
import { dateFormatter } from '../lib/time';
import type { Player } from '../lib/types';
import './home-wrapped.css';

const homeEnd = availabilityDate(new Date(SEASON_ONE_START + WRAPPED_HOME_DAYS * 86_400_000));
const kickoff = dateFormatter({month:'short',day:'numeric'})(SEASON_ONE_START);

function KickoffCountdown(){
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    let timer:number|undefined;
    function tick(){
      window.clearTimeout(timer);
      if(document.hidden)return;
      const current=Date.now();
      setNow(current);
      const remaining=SEASON_ONE_START-current;
      if(remaining>0)timer=window.setTimeout(tick,remaining%1000||1000);
    }
    tick();
    document.addEventListener('visibilitychange',tick);
    return ()=>{
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange',tick);
    };
  },[]);
  const seconds=Math.max(0,Math.ceil((SEASON_ONE_START-now)/1000));
  const parts=[Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60];
  return <span role="timer" aria-label="Time until Season 1 kickoff" className="kickoff-countdown">
    {parts.map((value,i)=><span key={i}>{String(value).padStart(2,'0')}<small>{'dhms'[i]}</small></span>)}
  </span>;
}

export function HomeWrapped({player,profile=false}:{player?:Player;profile?:boolean}) {
  const {games,rivalries}=useStore();
  const [params]=useSearchParams();
  const preview=import.meta.env.DEV && params.has('wrappedPreview');
  const today=useAvailabilityDate();
  const visible=preview || (today>=SEASON_ONE_DAY && (profile || today<homeEnd));
  const eligible=useMemo(()=>visible && player && divisionQualifiers(games,rivalries,SEASON_ONE_START-1),
    [visible,player,games,rivalries]);
  if(!preview && !profile && today<SEASON_ONE_DAY)return <Link className="wrapped-strip wrapped-teaser" to="/elo">
    <time dateTime={SEASON_ONE_DAY}>{kickoff}</time>
    <strong><span>Season 0 Wrapped <i>+</i> </span>Season 1 kickoff</strong>
    <KickoffCountdown/>
    <b>Learn more <ArrowRight size={16} aria-hidden="true"/></b>
  </Link>;
  if(!visible)return null;

  // Preview the two strips together without changing the browser's selected identity.
  const sample=preview && !profile && params.get('banner');
  const person=player && eligible && eligible.has(player.id) ? player :
    sample==='selected' ? player??{name:'josh',id:''} : sample ? {name:sample,id:''} : null;
  const href=person && '/wrapped.html?'+(preview?'player='+encodeURIComponent(person.name):'id='+encodeURIComponent(person.id));
  if(profile)return href && <a className="wrapped-bookmark" href={href}>
    <Ticket size={18} aria-hidden="true"/> Season 0 Wrapped <ArrowRight size={16} aria-hidden="true"/>
  </a>;
  const personal=person && href && <a className="wrapped-strip" href={href} style={{'--kit':playerAppearance(person).color} as CSSProperties}>
    <Ticket size={22} aria-hidden="true"/>
    <strong>Your Season 0 Wrapped</strong>
    <span>Saved in My profile</span>
    <b>Open <ArrowRight size={17} aria-hidden="true"/></b>
  </a>;
  return <div className="wrapped-duo">
    {personal}
    <a className="wrapped-strip league-strip" href="/wrapped.html?league">
      <Flag size={21} aria-hidden="true"/>
      <strong>League Wrapped</strong><span>Season 0</span>
      <b>Open <ArrowRight size={17} aria-hidden="true"/></b>
    </a>
  </div>;
}
