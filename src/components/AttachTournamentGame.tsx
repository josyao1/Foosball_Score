import { roundLabel } from '../lib/tournaments';
import {useState} from 'react';
import {Trophy} from 'lucide-react';
import {Dialog} from './Dialog';
import {useStore} from '../lib/store';
import {attachmentOptions,type Option} from '../lib/attachGame';
import {gameScore} from '../lib/stats';
import type {Game,Rivalry} from '../lib/types';
import './attach-game.css';

export function AttachTournamentGame({game,rivalry}:{game:Game;rivalry:Rivalry}){
  const store=useStore();
  const [open,setOpen]=useState(false);
  const [choice,setChoice]=useState<Option>();
  const [error,setError]=useState('');
  const options=open?attachmentOptions(game,{...store,games:store.allGames}):[];
  const selected=options.find(o=>o.tournamentId===choice?.tournamentId && o.match===choice.match &&
    o.tournamentRevision===choice.tournamentRevision && o.gameRevision===choice.gameRevision);
  const score=gameScore(game);
  function close(){setOpen(false);setChoice(undefined);setError('');}
  async function save(){
    if(!selected)return;
    try{await store.attachGame(selected);close();}
    catch(e){setError(e instanceof Error?e.message:'Could not add this game.');}
  }
  return <>
    <button type="button" className="attach-cup" title="Add to tournament" aria-label="Add to tournament"
      onClick={()=>{setChoice(undefined);setError('');setOpen(true);}}>
      <Trophy size={16} aria-hidden="true"/><span>Add to tournament</span>
    </button>
    {open&&<Dialog title="Add to tournament" className="attach-dialog" onClose={close} dismissible={!store.busy}>
      <p><strong>{rivalry.player_a} {score.a}–{score.b} {rivalry.player_b}</strong></p>
      {options.length ? <>
        {options.map(o=><label key={o.tournamentId+o.match}>
          <input type="radio" name="series" checked={selected===o} disabled={store.busy}
            onChange={()=>{setChoice(o);setError('');}}/>
          <span><strong>{o.name}</strong><br/>{roundLabel(o.round)}{o.best > 1 && ' · Game ' + o.ticket.number + ' · Best of ' + o.best}</span>
        </label>)}
        <p>This result will count toward the series. The score and league stats stay the same. No Slack alert will be sent.</p>
      </>:<p>No matching series is open for this game. Both sides must be due to play each other with an even start.</p>}
      {error&&<p role="alert">{error}</p>}
      <div className="attach-actions">
        <button className="button secondary" disabled={store.busy} onClick={close}>{options.length?'Cancel':'Close'}</button>
        {!!options.length&&<button className="button primary" disabled={!selected||store.busy} onClick={save}>Add game</button>}
      </div>
    </Dialog>}
  </>;
}
