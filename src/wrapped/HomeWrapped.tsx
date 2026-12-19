import { useMemo, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Ticket } from 'lucide-react';
import { divisionQualifiers } from '../lib/divisionRecords';
import { playerAppearance } from '../lib/playerAppearance';
import { availabilityDate, useAvailabilityDate } from '../lib/playerAvailability';
import { SEASON_ONE_DAY, SEASON_ONE_START, WRAPPED_HOME_DAYS } from '../lib/seasons';
import { useStore } from '../lib/store';
import type { Player } from '../lib/types';
import './home-wrapped.css';

const homeEnd = availabilityDate(new Date(SEASON_ONE_START + WRAPPED_HOME_DAYS * 86_400_000));

export function HomeWrapped({player,profile=false}:{player:Player;profile?:boolean}) {
  const {games,rivalries}=useStore();
  const [params]=useSearchParams();
  const preview=import.meta.env.DEV && params.has('wrappedPreview');
  const today=useAvailabilityDate();
  const visible=preview || (today>=SEASON_ONE_DAY && (profile || today<homeEnd));
  const eligible=useMemo(()=>visible && divisionQualifiers(games,rivalries,SEASON_ONE_START-1),
    [visible,games,rivalries]);
  if(!eligible || !eligible.has(player.id))return null;

  const query:Record<string,string>=preview ? {player:player.name} : {id:player.id};
  const href='/wrapped.html?'+new URLSearchParams(query);
  if(profile)return <a className="wrapped-bookmark" href={href}>
    <Ticket size={18} aria-hidden="true"/> Season 0 Wrapped <ArrowRight size={16} aria-hidden="true"/>
  </a>;
  return <a className="wrapped-strip" href={href} style={{'--kit':playerAppearance(player).color} as CSSProperties}>
    <Ticket size={22} aria-hidden="true"/>
    <strong>Your Season 0 Wrapped</strong>
    <span>Saved in My profile</span>
    <b>Open <ArrowRight size={17} aria-hidden="true"/></b>
  </a>;
}
