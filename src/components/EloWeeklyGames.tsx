import { leagueDays } from '../lib/weeklyFeature';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { eloDelta, weeklyImpactGames, type EloGame } from '../lib/elo';
import { playerAppearance } from '../lib/playerAppearance';
import { score } from '../lib/stats';
import { gameDate } from '../lib/time';
import { PlayerJersey } from './PlayerJersey';
import { CarouselTrack } from './CarouselTrack';
export function EloWeeklyGames({impacts,weekStart}:{impacts:readonly EloGame[];weekStart:number}) {
  const games=weeklyImpactGames(impacts,weekStart);
  const list=useRef<HTMLOListElement>(null),listId=useId();
  const [compact,setCompact]=useState(false),[index,setIndex]=useState(0);
  const gameIds=games.map(impact=>impact.game.id).join('|');
  const carousel=compact&&games.length>1;
  function offset(element:HTMLOListElement,index:number) {
    const item=element.children[index];
    if(!item)return 0;
    return Math.max(0,Math.min(element.scrollWidth-element.clientWidth,item.getBoundingClientRect().left-element.getBoundingClientRect().left+element.scrollLeft-1));
  }
  useEffect(()=>{
    const element=list.current;if(!element)return;
    const sync=()=>{
      const narrow=element.clientWidth>0&&element.clientWidth<=850;
      setCompact(narrow);
      if(!narrow)element.scrollLeft=0;
      let closest=0,distance=Infinity;
      for(let i=0;i<element.children.length;i++){
        const gap=Math.abs(offset(element,i)-element.scrollLeft);
        if(gap<distance){closest=i;distance=gap;}
      }
      setIndex(closest);
      const travel=element.scrollWidth-element.clientWidth;
      element.parentElement?.style.setProperty('--swipe-progress',String(travel>0?Math.max(0,Math.min(1,element.scrollLeft/travel)):0));
    };
    element.scrollLeft=0;sync();
    element.addEventListener('scroll',sync,{passive:true});window.addEventListener('resize',sync);
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(sync);observer?.observe(element);
    return ()=>{element.removeEventListener('scroll',sync);window.removeEventListener('resize',sync);observer?.disconnect();};
  },[gameIds]);
  const goTo=(target:number)=>{
    const element=list.current;if(!element)return;
    const next=Math.max(0,Math.min(games.length-1,target));
    element.scrollTo({left:offset(element,next),behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  };
  return <section className="elo-weekly-games" aria-label="Biggest swings this week">
    <header><h2>Biggest swings this week</h2><span>Since {leagueDays(weekStart)[0]} · Pacific time</span></header>
    <p className="elo-impact-note">Ranked by the largest individual rating change.</p>
    {games.length?<div className="elo-impact-carousel"><ol ref={list} id={listId} className="elo-impact-grid" aria-label="Biggest rating swings" tabIndex={carousel?0:undefined} onKeyDown={event=>{
      if(!carousel||event.target!==event.currentTarget)return;
      const next=event.key==='ArrowRight'?index+1:event.key==='ArrowLeft'?index-1:event.key==='Home'?0:event.key==='End'?games.length-1:null;
      if(next===null)return;event.preventDefault();goTo(next);
    }}>{games.map((impact,i)=>{
      const result=score(impact.game.goals),names=(side:'a'|'b')=>impact.changes.filter(c=>c.side===side).map(c=>c.player.name).join(' & ');
      return <li key={impact.game.id}><Link className="elo-impact-card" to={`/game/${impact.game.id}`} aria-label={`View rating swing: ${names('a')} vs ${names('b')}, ${result.a}–${result.b}`} style={{'--impact-color':playerAppearance(impact.largest.player).color} as CSSProperties}>
        <div className="elo-impact-meta"><span>#{i+1} swing</span><time dateTime={impact.game.ended_at!}>{gameDate(impact.game.ended_at!)}</time><ArrowUpRight size={16}/></div>
        <div className="elo-impact-size"><strong className={impact.largest.delta>=0?'elo-positive':'elo-negative'}>{eloDelta(impact.largest.delta)}</strong><span>{impact.largest.player.name}<small>largest move</small></span></div>
        <div className="elo-impact-match">{(['a','b'] as const).map(side=><div key={side}><span className="elo-impact-kits" aria-hidden="true">{impact.changes.filter(c=>c.side===side).map(c=><PlayerJersey key={c.player.id} name={c.player.name} appearance={playerAppearance(c.player)} decorative/>)}</span><span>{names(side)}</span><b>{result[side]}</b></div>)}</div>
        <div className="elo-impact-deltas">{impact.changes.map(c=><span key={c.player.id}>{c.player.name}<b className={c.delta>=.05?'elo-positive':c.delta<=-.05?'elo-negative':''}>{eloDelta(c.delta)}</b></span>)}</div>
      </Link></li>;
    })}</ol>{carousel&&<><div className="elo-impact-controls"><span>Swipe to explore</span><div><button type="button" aria-label="Previous rating swing" aria-controls={listId} disabled={index===0} onClick={()=>goTo(index-1)}><ChevronLeft size={18}/></button><span role="status" aria-live="polite">{index+1} / {games.length}</span><button type="button" aria-label="Next rating swing" aria-controls={listId} disabled={index===games.length-1} onClick={()=>goTo(index+1)}><ChevronRight size={18}/></button></div></div><CarouselTrack index={index} count={games.length} label="Rating swing position" controls={listId} goTo={goTo}/></>}</div>:<p className="elo-impact-empty">No rating-changing games this week.</p>}
  </section>;
}
