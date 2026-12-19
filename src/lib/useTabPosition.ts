import { useEffect, useRef } from 'react';

// A shorter tab can make the browser clamp scrollY even with scroll resets
// disabled. Keep just enough page height for the current viewport to fit.
export function useTabPosition() {
  const page = useRef<HTMLElement>(null);
  const release = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => release.current?.(), []);

  function holdPosition() {
    const element = page.current;
    if (!element) return;
    const y = window.scrollY;
    const needed = window.innerHeight - element.getBoundingClientRect().top;
    release.current?.();
    if (y <= 0 || needed <= 0) return;
    element.style.minHeight = needed + 'px';
    let floor = needed;
    const shrink = () => {
      const height = needed - (y - window.scrollY);
      if (window.scrollY <= 0 || height <= 0) clear();
      else if (height < floor) {
        floor = height;
        element.style.minHeight = height + 'px';
      }
    };
    const clear = () => {
      element.style.removeProperty('min-height');
      window.removeEventListener('scroll', shrink);
      window.removeEventListener('resize', clear);
      release.current = undefined;
    };
    release.current = clear;
    window.addEventListener('scroll', shrink, {passive:true});
    window.addEventListener('resize', clear);
  }
  return {page, holdPosition};
}
