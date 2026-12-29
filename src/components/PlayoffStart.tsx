import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play } from 'lucide-react';
import { startPlayoffGame } from '../lib/playoffSeries';
import { useStore } from '../lib/store';

export function PlayoffStart({number,compact=false}:{number:number;compact?:boolean}) {
  const store=useStore(), navigate=useNavigate();
  const pending=useRef(false);
  const [error,fail]=useState('');
  const [starting,setStarting]=useState(false);
  async function play(){
    if(pending.current||store.busy)return;
    pending.current=true;
    setStarting(true);
    fail('');
    try{
      const {game,created}=await startPlayoffGame(store,number);
      navigate('/game/'+game.id,{state:{kickoff:created}});
    } catch(e){
      fail(e instanceof Error ? e.message : 'Could not start the game. Try again.');
    } finally {
      pending.current=false;
      setStarting(false);
    }
  }
  return <>
    <button type="button" className={compact?'playoff-next':'button primary playoff-next'}
      disabled={starting||store.busy} onClick={play}>
      <Play size={15} aria-hidden="true"/>{starting?'Starting…':'Play game '+number}
    </button>
    {error&&<span role="alert" className="form-error">{error}</span>}
  </>;
}
