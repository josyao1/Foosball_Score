import { CarouselTrack, updateCarouselProgress } from './CarouselTrack';
import { usePageState } from './PageHistory';
import { useLayoutEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { PlayerJersey } from "./PlayerJersey";
import { Dialog } from "./Dialog";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";

function ticketOffset(list: HTMLUListElement, index: number) {
  const item = list.children[index];
  if (!item) return 0;
  const padding = Number.parseFloat(getComputedStyle(list).scrollPaddingLeft) || 0;
  const left = item.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft - padding;
  return Math.max(0, Math.min(left, list.scrollWidth - list.clientWidth));
}

export function PlayerCarousel({ entries }: { entries: {id:string;name:string;out?:boolean;content:ReactNode}[] }) {
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const hintId = useId();
  const [query, setQuery] = useState<string|null>(null);
  const results = query === null ? [] : entries
    .filter(entry => entry.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b) => a.name.localeCompare(b.name));
  const [narrow, setNarrow] = useState(false);
  const [playerId, setPlayerId] = usePageState<string | null>("passport-player", null);
  const entryIds = entries.map(entry => entry.id).join("|");
  const previousIds = useRef(entryIds);
  const index = Math.max(0, entries.findIndex(entry => entry.id === playerId));

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const sync = () => {
      const mobile = typeof window.matchMedia === "function"
        ? window.matchMedia("(max-width: 760px)").matches
        : window.innerWidth <= 760;
      setNarrow(mobile);
      let nearest = 0;
      let distance = Infinity;
      if (mobile && list.scrollWidth > list.clientWidth) {
        for (let i = 0; i < list.children.length; i++) {
          const delta = Math.abs(ticketOffset(list, i) - list.scrollLeft);
          if (delta < distance) { nearest = i; distance = delta; }
        }
      }
      updateCarouselProgress(list);
      setPlayerId(entries[nearest]?.id ?? null);
    };
    // Restore the player on Back. A newly selected profile still moves to the front.
    list.scrollLeft = previousIds.current === entryIds ? ticketOffset(list, index) : 0;
    previousIds.current = entryIds;
    sync();
    list.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(sync) : null;
    observer?.observe(list);
    return () => {
      list.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      observer?.disconnect();
    };
  }, [entryIds]);

  function goTo(target: number) {
    const list = listRef.current;
    if (!list) return;
    const next = Math.max(0, Math.min(target, entries.length - 1));
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({ left: ticketOffset(list, next), behavior: reduce ? "auto" : "smooth" });
  }

  function jump(id: string, keyboard: boolean) {
    const target = entries.findIndex(entry=>entry.id===id);
    const item = listRef.current?.children[target];
    setQuery(null);
    if (!item) return;
    // Wait for the modal to release focus before focusing the passport.
    requestAnimationFrame(()=>{
      if (!item.isConnected) return;
      if (narrow && listRef.current) listRef.current.scrollTo({left:ticketOffset(listRef.current,target),behavior:"instant"});
      else item.scrollIntoView({block:"center",behavior:"instant"});
      if (keyboard) item.querySelector<HTMLElement>(".passport-profile-link")?.focus({preventScroll:true});
    });
  }
  const carousel = narrow && entries.length > 1;
  return (
    <div className="player-carousel" role="region" aria-label="Player passports" aria-roledescription={carousel ? "carousel" : undefined}>
      {entries.length>1 && <div className="player-carousel-controls">
        <button type="button" className="passport-find" aria-haspopup="dialog" onClick={()=>setQuery("")}><Search size={16} aria-hidden="true"/>Find player</button>
        {carousel && <div className="player-carousel-navigation">
          <span id={hintId} className="rc-sr">Swipe or use the arrow keys, Home, or End to browse players.</span>
          <button type="button" aria-label="Previous player" aria-controls={listId} disabled={index === 0} onClick={() => goTo(index - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
          <span role="status" aria-live="polite" aria-atomic="true">{index + 1} / {entries.length}<span className="rc-sr"> players</span></span>
          <button type="button" aria-label="Next player" aria-controls={listId} disabled={index === entries.length - 1} onClick={() => goTo(index + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
        </div>}
      </div>}
      {query!==null && <Dialog title="Find player" className="passport-picker" onClose={()=>setQuery(null)} closeOnBackdrop>
        <input type="search" aria-label="Search players" placeholder="Search players" value={query}
          onChange={e=>setQuery(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter' && !e.nativeEvent.isComposing && results.length===1)jump(results[0].id,true)}}/>
        <div className="passport-roster">
          {results.map(entry=><button type="button" key={entry.id} onClick={event=>jump(entry.id,event.detail===0)}>
            <PlayerJersey name={entry.name} decorative/>
            <span>{entry.name}</span>
            {entry.out && <small>Out</small>}
          </button>)}
        </div>
        {!results.length && <p role="status">No players found.</p>}
      </Dialog>}
      <ul
        id={listId}
        ref={listRef}
        className="passport-grid player-carousel-list"
        aria-label="Players"
        aria-describedby={carousel ? hintId : undefined}
        tabIndex={carousel ? 0 : undefined}
        onKeyDown={event => {
          if (!carousel || event.target !== event.currentTarget) return;
          const target = event.key === "ArrowLeft" ? index - 1 : event.key === "ArrowRight" ? index + 1 : event.key === "Home" ? 0 : event.key === "End" ? entries.length - 1 : null;
          if (target === null) return;
          event.preventDefault();
          goTo(target);
        }}
      >
        {entries.map((entry, i) => <li key={entry.id} aria-label={carousel ? `${i + 1} of ${entries.length}` : undefined}>{entry.content}</li>)}
      </ul>
      {carousel && <CarouselTrack index={index} count={entries.length} label="Player position" controls={listId} goTo={goTo}/>}
    </div>
  );
}
