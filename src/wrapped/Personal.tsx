import { useRef, useState } from 'react';
import { ArrowUpRight, Download } from 'lucide-react';
import { RUNGS } from '../lib/types';
import { usePlayerAppearance } from '../lib/PlayerAppearanceContext';
import { PlayerJersey } from '../components/PlayerJersey';
import { labels, plural, report, titleCase as cap } from './Crown';
import type { Story } from './season';
import { Scene } from './Scene';

type Props={s:Story};

export function Origins({s}:Props){
  const {title,body,steps,gameNumber,attempt}=s.start;
  const win=attempt>0;
  return <Scene value={title} title="" body={body}
    art={<div className="origin">{steps.map(m=><a key={m.id} href={report(m.id)} target="_blank" rel="noreferrer">
      <span className={'mini-pair'+(m.partner?' together':'')}>
        <PlayerJersey name={s.player} decorative/>{m.partner?'&':'vs'}<PlayerJersey name={m.partner??m.versus[0]} decorative/>
      </span>
      <span><small>{m.date} · {m.partner?'with ':'vs '}{m.partner??m.versus[0]}</small>{m.caption}</span>
      <b>{m.score}</b>
    </a>)}</div>}
    stats={win?[['League debut',s.debut],['First solo win','Game '+gameNumber],['Singles attempt','#'+attempt]]:[['League debut',s.debut],['Singles',s.solo],['Opponents',s.opponents]]}/>;
}

export function Shuffle({s}:Props){
  const [index,setIndex]=useState(0);
  const {games,wins}=s.rotation!;
  const current=games[index];
  const names=[s.player,...games.map(g=>g.partner)];
  const order=[s.player,current.partner,...current.versus];
  return <Scene value={wins===3?'Clean sweep':'Three partners'} title={wins===3?'Three for three.':'One table.'}
    body={'On '+current.date+', you played all three doubles pairings with '+new Intl.ListFormat('en').format(names.slice(1).map(cap))+'. '+(wins===3?'You won with every partner.':'You won twice. Pick a score to switch the teams.')}
    art={<div className="shuffle">
      <div className="formation">{names.map(n=><span key={n} style={{left:[13,34,66,87][order.indexOf(n)]+'%'}}><PlayerJersey name={n} decorative/>{n}</span>)}<b>vs</b></div>
      <div className="game-picks">{games.map((g,i)=><button aria-pressed={i===index} key={g.id} onClick={()=>setIndex(i)}><small>with {g.partner}</small>{g.score}</button>)}</div>
    </div>}
    action={<a className="quiet" href={report(current.id)} target="_blank" rel="noreferrer">With {cap(current.partner)} · {current.score}<ArrowUpRight size={16}/></a>}
    stats={[[ 'Played',current.date],['Record',wins+'W – '+(3-wins)+'L'],['Goals for',games.reduce((n,m)=>n+Number(m.score.split('–')[0]),0)]]}/>;
}

export function Signature({s}:Props){
  const {winners,signature}=s;
  const [pick,setPick]=useState(winners.at(-1));
  const type=(m:typeof winners[number])=>[m.extra?'Overtime':'',m.dunk?'Dunk':'',m.bank?'Bank':''].filter(Boolean).join(' · ');
  const detail=(m:typeof winners[number])=>[m.date,cap(m.rung),type(m)].filter(Boolean).join(' · ');
  return <Scene value={signature.title} title="" body={signature.body}
    action={pick&&<p className="map-hint">Pick a winning shot to see the game.</p>}
    art={pick?<div className="finish-map">
      <div className="key"><span><i/>Winner</span><span><i className="extra"/>OT</span><span><i className="dunk"/>Dunk</span><span><i className="bank"/>Bank</span></div>
      {RUNGS.map(rung=><div className="goal-rail" key={rung}>
        <small>{cap(rung)}</small>
        <div>{winners.filter(m=>m.rung===rung).map(m=>
          <button key={m.id} title={detail(m)+' vs '+m.versus.join(' & ')} aria-label={detail(m)+' vs '+m.versus.join(' & ')+', '+m.score} aria-pressed={m===pick} onClick={()=>setPick(m)}>
            <i className={[m.extra?'extra':'',m.dunk?'dunk':'',m.bank?'bank':''].join(' ')}/>
          </button>)}</div>
      </div>)}
      <a aria-live="polite" className="chosen-game" href={report(pick.id)} target="_blank" rel="noreferrer">
        <span><small>{detail(pick)}</small>{pick.partner?'With '+pick.partner+' ':''}vs {pick.versus.join(' & ')}</span>
        <b>{pick.score}</b><ArrowUpRight size={16}/>
      </a>
    </div>:<PlayerJersey name={s.player}/>}
    stats={pick?[['Winning shots',winners.length],['In overtime',winners.filter(m=>m.extra).length],['From goalie',winners.filter(m=>m.rung==='goalie').length]]:[['Played',s.games],['Singles',s.solo],['Teammates',s.partners]]}/>;
}

function LeadTrace({lead}:{lead:number[]}){
  const scale=26/Math.max(...lead.map(Math.abs));
  const x=(i:number)=>4+292*i/(lead.length-1);
  const y=(v:number)=>30-v*scale;
  const path=lead.map((v,i)=>(i?'L':'M')+x(i)+' '+y(v)).join(' ');
  return <svg className="win-trace" viewBox="0 0 300 60" aria-hidden="true">
    <path d="M4 30H296" stroke="currentColor" opacity=".42" strokeDasharray="3 4"/>
    <path d={path+' V30 H4 Z'} fill="currentColor" opacity=".13"/>
    <path d={path} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"/>
    <circle cx="296" cy={y(lead.at(-1)!)} r="4" fill="currentColor"/>
  </svg>;
}

export function BestWins({s}:Props){
  const [index,select]=useState(0);
  const current=s.best[index];
  if(!current)return <Scene value={s.featured.score} title="A game to remember."
    body={s.featured.body} art={<PlayerJersey name={s.player}/>}
    action={<a className="quiet" href={report(s.featured.id)} target="_blank" rel="noreferrer">Match report <ArrowUpRight size={16}/></a>}
    stats={[[ 'Games',s.games],['Singles rivals',s.opponents],['Teammates',s.partners]]}/>;
  return <Scene value={current.score} title={current.title+'.'} body={current.body}
    action={<><LeadTrace lead={current.lead}/>
      <a className="quiet" href={report(current.id)} target="_blank" rel="noreferrer">
        {current.date} · Match report <ArrowUpRight size={16}/>
      </a></>}
    art={<div className="best-wins">
      <h3>{s.best.length===1?'Your winning game':'Your top '+s.best.length+' wins'}</h3>
      {s.best.map((game,i)=><button key={game.id} aria-pressed={i===index} onClick={()=>select(i)}>
        <b>#{i+1}</b>
        <span className="win-kits">{game.versus.map(n=><PlayerJersey key={n} name={n} decorative/>)}</span>
        <span><small>{game.date}{game.partner?' · with '+game.partner:''}</small>vs {game.versus.join(' & ')}</span>
        <strong>{game.score}</strong>
      </button>)}
    </div>}
    stats={[['Biggest deficit',current.deficit],['Lead changes',current.changes],['Your match points saved',current.saves]]}/>;
}

export function Credits({s}:Props){
  const {color,trim}=usePlayerAppearance(s.player);
  const ref=useRef<SVGSVGElement>(null);
  const [error,setError]=useState(false);
  async function save(){
    const svg=ref.current!.cloneNode(true) as SVGSVGElement;
    // Set dimensions on the exported jersey since the download has no page CSS.
    svg.querySelector('.player-jersey')?.setAttribute('width','100%');
    const image=new Image();
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
    try{
      image.src=url;
      await image.decode();
      const canvas=document.createElement('canvas');
      canvas.width=1440;canvas.height=960;
      canvas.getContext('2d')!.drawImage(image,0,0,1440,960);
      const link=document.createElement('a');
      link.href=canvas.toDataURL('image/png');
      link.download=s.player+'-season-0.png';
      link.click();
      setError(false);
    }catch{setError(true);}
    finally{URL.revokeObjectURL(url);}
  }
  const crowns=s.earned.map(k=>labels[k]).join(' & ');
  const number=String(s.ticket).padStart(3,'0');
  return <div className="credits">
    <svg ref={ref} width="720" height="480" viewBox="0 0 720 480" role="img" aria-label={s.player+' · '+s.signature.title+' · '+s.elo+' Solo Elo'} fontFamily="Georgia, serif">
      <defs>
        <pattern id="stripe" width="15" height="15" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="3" height="15" fill="#fff" opacity=".05"/></pattern>
      </defs>
      <rect width="720" height="480" rx="24" fill={color}/>
      <rect width="720" height="480" rx="24" fill="url(#stripe)"/>
      <rect x="15" y="15" width="690" height="450" rx="15" fill="none" stroke="#ffdc91" strokeWidth="2"/>
      <g fill="#fff6e6" fontWeight="bold">
        <text x="40" y="66" fontSize="32">tabletalk.</text>
        <text x="678" y="66" fontSize="24" textAnchor="end">Season <tspan fontFamily="Arial, sans-serif">0</tspan> Wrapped</text>
        <path d="M40 90H680" stroke="#ffdf9f"/>
        <text x="40" y="180" fontSize="76" letterSpacing="-3">{s.player}</text>
        <text x="41" y="237" fontSize="42" fill="#ffda91">{s.signature.title}</text>
        <text x="42" y="286" fontSize="22" fontFamily="Arial">{plural(s.games,'game')} · {crowns?'Held the '+crowns+(s.earned.length>1?' crowns':' crown'):labels[s.division]}</text>
        <circle cx="586" cy="201" r="91" fill="#fff3d9" stroke={trim} strokeWidth="6"/>
        <svg x="522" y="133" width="128" height="138" viewBox="0 0 100 108"><PlayerJersey name={s.player} decorative/></svg>
        {crowns&&<path d="M551 126L543 90 568 106 586 78 604 106 629 90 621 126Z" fill="#ffc454" stroke="#66401c" strokeWidth="4" strokeLinejoin="round"/>}
      </g>
      <rect x="23" y="324" width="674" height="132" rx="12" fill="#fff1d9"/>
      <path d="M30 315H690" strokeDasharray="7 7" stroke="#fff1d9"/>
      {[[s.elo,'Solo Elo'],[s.rival,'Rival'],[s.winners.length,'Winners'],['#'+number,'Ticket']].map(([v,l],i)=>
        <g key={l} transform={'translate('+(110+i*166)+' 386)'} textAnchor="middle" fill={color}>
          <text fontWeight="bold" fontSize="36">{v}</text>
          <text fontSize="22" y="36" fontFamily="Arial">{l}</text>
        </g>)}
    </svg>
    <button onClick={save}><Download size={18}/>Save ticket</button>
    {error&&<small role="alert">Couldn’t save the ticket. Try again.</small>}
  </div>;
}
