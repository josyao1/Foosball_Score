import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronsUp, Eye, ArrowLeft, Trophy } from 'lucide-react';
import { PlayoffStart } from '../components/PlayoffStart';
import { PlayerJersey } from '../components/PlayerJersey';
import { useStore } from '../lib/store';
import { lifetimeWins, playoffState } from '../lib/playoffSeries';
import { divisionRecords, promotionCreditValue } from '../lib/divisionRecords';
import { SEASON_ONE_START, SEASON_ONE_DAY } from '../lib/seasonDates';
import { useAvailabilityDate } from '../lib/playerAvailability';
import { gameScore, clock, duration } from '../lib/stats';
import { dateFormatter } from '../lib/time';
import './promotion.css';

const date=dateFormatter({month:'short',day:'numeric'});

export default function Promotion(){
  const store=useStore();
  const closed=useAvailabilityDate()>=SEASON_ONE_DAY;
  const state=playoffState(store);
  const records=useMemo(()=>divisionRecords(store.games,store.rivalries,store.players,
    Math.min(Date.now(),SEASON_ONE_START-1)).d2,[store.games,store.rivalries,store.players]);
  if(!state)return <p className="empty-state">The playoff is unavailable. <Link to="/divisions">Divisions</Link></p>;
  const {series,draw,live,winner,next}=state;
  const [leftPlayer,rightPlayer]=draw.entries;
  const [leftWins,rightWins]=lifetimeWins(store,leftPlayer.id,rightPlayer.id);
  const compare=new URLSearchParams({a:leftPlayer.id,b:rightPlayer.id});
  const [a,b]=series.wins;
  const last=winner||closed ? series.games.length : next;
  const pending=Array.from({length:7-last},(_,i)=>last+i+1);
  const guaranteed=4+Math.min(a,b);
  const groups=winner||closed ? [['Not played',pending] as const] :
    [['Upcoming',pending.filter(n=>n<=guaranteed)],['If needed',pending.filter(n=>n>guaranteed)]] as const;
  const headline=winner ? winner.name+' earns the D1 spot' : closed ? 'Playoff closed' :
    a===3 && b===3 ? 'Game 7 decides it' : Math.max(a,b)===3 ? draw.entries[a>b?0:1].name+' is one win away' :
    'One spot in Division 1';
  return <article className="playoff">
    <div className="playoff-links">
      <Link className="playoff-back" to="/divisions"><ArrowLeft size={15}/>Divisions</Link>
      <Link className="playoff-history" to={'/compare?'+compare}>
        Lifetime H2H <strong>{leftPlayer.name} {leftWins}–{rightWins} {rightPlayer.name}</strong><ArrowUpRight size={14} aria-hidden="true"/>
      </Link>
    </div>
    <header className="playoff-poster">
      <div className="playoff-marquee"><ChevronsUp size={18}/>Promotion playoff</div>
      <h1>{headline}</h1>
      <div className="playoff-duel">
        {draw.entries.map((p,i)=><div className="playoff-side" key={p.id}>
          <PlayerJersey name={p.name} decorative/><strong>{p.name}</strong>
          <span aria-label={series.wins[i]+' of 4 wins'}>{[0,1,2,3].map(j=><i key={j} className={j<series.wins[i]?'filled':''}/>)}</span>
        </div>)}
        <div className="playoff-score"><strong aria-label={'Aiden '+a+', Frank '+b}>{a}<span aria-hidden="true"/>{b}</strong><small>Best of seven</small></div>
      </div>
      <footer>{winner ? <><Trophy size={15}/>Season 1 · Division 1</> : closed ? 'No winner before the deadline' :
        <>First to four wins <span>·</span> Finish by Dec 31 (PT)</>}</footer>
    </header>
    <div className="playoff-columns">
      <section>
        <div className="playoff-section"><h2>The series</h2><small>Rated singles</small></div>
        <ol>{Array.from({length:last},(_,i)=>{
          const game=series.games[i], n=i+1;
          const label=<strong>Game {n}</strong>;
          if(game){
            const scores=gameScore(game);
            const [left,right]=game.tournament!.a===draw.entries[0].id ? [scores.a,scores.b]:[scores.b,scores.a];
            return <li key={n} className={game.ended_at?'':'is-next'}>
              <Link to={'/game/'+game.id} aria-label={(game.ended_at?'View':'Resume')+' game '+n+', Aiden '+left+', Frank '+right}>
                {label}<span className="playoff-result">
                  <PlayerJersey name={draw.entries[0].name} decorative/><b className={left>right?'ahead':''}>{left}</b>–<b className={right>left?'ahead':''}>{right}</b><PlayerJersey name={draw.entries[1].name} decorative/>
                </span>
                <small>{game.ended_at?clock(duration(game)):closed?'Expired':'Resume'} <ArrowUpRight size={14}/></small>
              </Link>
              {!game.ended_at&&!closed&&<Link to={'/game/'+game.id+'/watch'}><Eye size={16}/>Watch</Link>}
            </li>;
          }
          if(!winner&&!live&&!closed&&n===next)return <li key={n} className="is-next">{label}<PlayoffStart number={n}/></li>;
          return null;
        })}</ol>
        {pending.length>0 && <div className="playoff-remaining">
          {groups.map(([label,numbers])=>numbers.length>0 && <div key={label}>
            <small>{label}</small>{numbers.map(n=><b key={n} aria-label={'Game '+n}>{n}</b>)}
          </div>)}
        </div>}
      </section>
      <section>
        <div className="playoff-section"><h2>Road to the playoff</h2></div>
        {draw.entries.map(p=>{
          const wins=records.find(r=>r.player.id===p.id)?.matches.filter(m=>m.result==='Win')??[];
          const firsts=new Map<string,string>();
          for(const m of wins)firsts.set(m.opponent.id,m.game.id);
          return <details key={p.id} open className="playoff-run">
            <summary><PlayerJersey name={p.name} decorative/><strong>{p.name}</strong><small>{wins.length} {wins.length===1?'win':'wins'} vs D1</small></summary>
            {wins.map(m=><Link key={m.game.id} to={'/game/'+m.game.id}>
              <small>{date(m.game.ended_at!)}</small>
              <PlayerJersey name={m.opponent.name} decorative/>{m.opponent.name}
              {firsts.get(m.opponent.id)===m.game.id&&<small className="playoff-credit">+{promotionCreditValue(m.opponent,SEASON_ONE_START-1)}</small>}
              <strong>{m.playerScore}–{m.opponentScore}</strong><ArrowUpRight size={14}/>
            </Link>)}
          </details>;
        })}
      </section>
    </div>
  </article>;
}
