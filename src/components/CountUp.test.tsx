// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CountUp } from './CountUp';

function motion(reduced=false) {
  vi.stubGlobal('matchMedia',vi.fn(()=>({matches:reduced,addEventListener:vi.fn(),removeEventListener:vi.fn()})));
  let frame:FrameRequestCallback|undefined;
  vi.stubGlobal('requestAnimationFrame',vi.fn((cb:FrameRequestCallback)=>{frame=cb;return 1;}));
  const cancel=vi.fn();vi.stubGlobal('cancelAnimationFrame',cancel);
  vi.spyOn(performance,'now').mockReturnValue(0);
  return {tick:(time:number)=>act(()=>frame?.(time)),cancel};
}
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});
it('counts up, exposes only the final accessible value, and settles exactly',()=>{
  const {tick}=motion();const view=render(<CountUp value={604}/>);
  const number=view.getByRole('img',{name:'604'});
  expect(number.textContent).toBe('0');
  tick(300);expect(Number(number.textContent)).toBeGreaterThan(0);expect(Number(number.textContent)).toBeLessThan(604);
  tick(650);expect(number.textContent).toBe('604');
});
it('restarts on a period switch even with identical totals and cancels on unmount',()=>{
  const {tick,cancel}=motion();const view=render(<CountUp value={37} replayKey="week"/>);
  tick(650);expect(view.container.textContent).toBe('37');
  view.rerender(<CountUp value={37} replayKey="all"/>);expect(view.container.textContent).toBe('0');
  view.unmount();expect(cancel).toHaveBeenCalled();
});
it('shows final formatted values immediately with reduced motion',()=>{
  motion(true);const view=render(<CountUp value={285} format={n=>`${Math.floor(n/60)}h ${n%60}m`}/>);
  expect(view.getByRole('img',{name:'4h 45m'}).textContent).toBe('4h 45m');
  expect(requestAnimationFrame).not.toHaveBeenCalled();
});
it('retargets safely during an animation',()=>{
  const {tick,cancel}=motion();const view=render(<CountUp value={604}/>);
  tick(200);view.rerender(<CountUp value={37}/>);tick(650);
  expect(view.getByRole('img',{name:'37'}).textContent).toBe('37');expect(cancel).toHaveBeenCalled();
});
