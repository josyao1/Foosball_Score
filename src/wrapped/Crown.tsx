import { useState } from 'react';
import { ArrowUpRight, ChevronDown, Crown, Trophy } from 'lucide-react';
import { CrownArt } from '../components/CrownArt';
import { PlayerJersey } from '../components/PlayerJersey';
import type { CrownId, Review, Reign, Result } from './season';

export const labels={league:'League',d1:'D1',d2:'D2'};
export const titleCase=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
export const plural=(n:number,word:string)=>n+' '+word+(n===1?'':'s');
export const report=(id:string)=>'https://foosball-score.vercel.app/game/'+id;

function GameLink({game}:{game:Result}) {
  return <a className="result-line" target="_blank" rel="noreferrer" href={report(game.id)}>
    <span>{game.date}</span><span>{game.wonBy} vs {game.lostBy}</span><b>{game.score}</b><ArrowUpRight size={15}/>
  </a>;
}

export function crownStats(chain:Reign[]) {
  const records=new Map<string,{name:string;reigns:number;defenses:number;best:number}>();
  for(const {start,defenses} of chain){
    const name=start.wonBy,record=records.get(name)??{name,reigns:0,defenses:0,best:0};
    record.reigns++;
    record.defenses+=defenses.length;
    record.best=Math.max(record.best,defenses.length);
    records.set(name,record);
  }
  return [...records.values()].sort((a,b)=>b.best-a.best||b.defenses-a.defenses||b.reigns-a.reigns);
}

export function CrownPage({data,crown,change}:{data:Review;crown:CrownId;change:(b:CrownId)=>void}){
  const chain=data.crowns[crown],latest=chain.at(-1);
  const [reverse,setReverse]=useState(false);
  const records=crownStats(chain);
  const [leader]=records;
  const leaders=records.filter(r=>r.best===leader.best).map(r=>titleCase(r.name));
  const rows=chain.map((r,index)=>({...r,index}));
  return <>
    <div className="crown-heading">
      <h1>The Crown</h1>
      <div className="options" role="group" aria-label="Crown">
        {(['league','d1','d2'] as const).map(k=><button key={k} onClick={()=>change(k)} aria-pressed={crown===k}>{labels[k]}</button>)}
      </div>
    </div>
    <p className="rule">The first {crown==='league'?'singles':labels[crown]+' singles'} winner took it. Beat the holder in {crown==='league'?'any 1v1':'a singles game between two qualified '+labels[crown]+' players'} to take it next. All three crowns are unofficial.</p>
    {!latest?<p>No qualifying games yet.</p>:<div key={crown} className="appear">
      <div className="case">
        <div className="velvet"><CrownArt crown={crown} holder={latest.start.wonBy}/>
          <div className="champ"><PlayerJersey name={latest.start.wonBy} decorative/><div><small>Current holder</small><h2>{latest.start.wonBy}</h2></div>
          <span>Since {latest.start.date}<br/>{plural(latest.defenses.length,'defense')}</span></div>
        </div>
        <div className="record">
          <h3><Trophy size={19}/> Most defenses in one reign</h3>
          <strong>{leader.best} <i>by {leaders.join(' & ')}</i></strong>
          <div className="holders"><div><span>Holder</span><span>Reigns</span><span>Defenses</span><span>Best run</span></div>
          {records.map(r=><div key={r.name}><b><PlayerJersey name={r.name} decorative/>{r.name}{r.name===latest.start.wonBy&&<Crown size={14}/>}</b><span>{r.reigns}</span><span>{r.defenses}</span><b>{r.best}</b></div>)}</div>
        </div>
      </div>
      <div className="chain-title"><h2>Passing the crown</h2>
        <button onClick={()=>setReverse(v=>!v)}>{reverse?'Newest first ↓':'Oldest first ↓'}</button>
      </div>
      <p className="rule">{plural(records.length,'holder')} · {plural(chain.length-1,'handoff')} · {plural(chain.reduce((n,r)=>n+r.defenses.length,0),'defense')}</p>
      <ol className="chain">
        {(reverse?[...rows].reverse():rows).map(({start,defenses,index})=><li key={start.id}>
          <span className="peg">{index+1}</span>
          <details>
            <summary>
              <span className="when">{start.date}</span>
              <span className="transfer">{index===0?<span>First win</span>:<span><PlayerJersey name={start.lostBy} decorative/>{start.lostBy}</span>} → <b><PlayerJersey name={start.wonBy} decorative/>{start.wonBy}</b></span>
              <b className="score">{index===0?start.score:start.score.split('–').reverse().join('–')}</b>
              <span className={'count '+(defenses.length===leader.best&&leader.best?'best':'')}>{defenses.length===leader.best&&leader.best>0&&<Trophy size={14}/>}{plural(defenses.length,'defense')}</span>
              <ChevronDown size={17}/>
            </summary>
            <div className="defenses"><small>{index===0?'First title game':'Title change'}</small><GameLink game={start}/>
            {defenses.length>0?<><small>Successful defenses</small>{defenses.map(d=><GameLink game={d} key={d.id}/>)}</>:
            <p>{index===chain.length-1?'Waiting for the first challenge.':'The crown changed hands at the very next challenge.'}</p>}
            </div>
          </details>
        </li>)}
      </ol>
    </div>}
  </>;
}
