import { useLayoutEffect, useRef, useState } from 'react';
import { usePageState } from './PageHistory';

const PREVIEW_ROWS = 4;
const OVERSCAN = 3;
// 34px ball + 5px vertical gap. Horizontal spacing is fluid.
const ROW_HEIGHT = 39;

export function useGoalWindow(count: number) {
  const list = useRef<HTMLOListElement>(null);
  const [expanded, setExpanded] = usePageState('all-goals', false);
  const [columns, setColumns] = useState(8);
  const [windowRows, setWindowRows] = useState({first:0, last:PREVIEW_ROWS});
  const [focused, setFocused] = useState(0);
  const pending = useRef<number | null>(null);
  const rows = Math.ceil(count / columns);
  const canExpand = rows > PREVIEW_ROWS;
  const open = canExpand && expanded;

  useLayoutEffect(() => {
    const node = list.current!;
    const measure = () => {
      const tracks = getComputedStyle(node).gridTemplateColumns;
      if (tracks && tracks !== 'none' && !tracks.includes('repeat')) setColumns(tracks.split(' ').length);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Keep native page scrolling and the full scrollbar height. Only mount nearby rows.
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const top = list.current!.getBoundingClientRect().top;
      const first = Math.max(0, Math.min(rows - 1, Math.floor(-top / ROW_HEIGHT)) - OVERSCAN);
      const last = Math.min(rows, Math.max(1, Math.ceil((window.innerHeight - top) / ROW_HEIGHT)) + OVERSCAN);
      setWindowRows(old => old.first === first && old.last === last ? old : {first, last});
    };
    update();
    window.addEventListener('scroll', update, {passive:true});
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [open, rows, columns]);

  const first = open ? Math.min(rows - 1, windowRows.first) : 0;
  const last = Math.min(rows, open ? windowRows.last : PREVIEW_ROWS);
  const start = first * columns, end = Math.min(count, last * columns);
  const limit = open ? count : end;
  const active = focused >= start && focused < end ? focused : start;
  const padding = {paddingTop:first * ROW_HEIGHT, paddingBottom:open ? (rows - last) * ROW_HEIGHT : 0};

  function move(index: number) {
    const target = Math.max(0, Math.min(limit - 1, index));
    const button = list.current?.querySelector<HTMLButtonElement>(`button[data-index="${target}"]`);
    if (button) return button.focus();
    const row = Math.floor(target / columns);
    pending.current = target;
    setWindowRows({first:Math.max(0,row-OVERSCAN), last:Math.min(rows,row+OVERSCAN+1)});
  }
  useLayoutEffect(() => {
    if (pending.current === null) return;
    list.current?.querySelector<HTMLButtonElement>(`button[data-index="${pending.current}"]`)?.focus();
    pending.current = null;
  }, [start, end]);

  return {list, open, canExpand, setExpanded, start, end, limit, active, setFocused, padding, move, columns};
}
