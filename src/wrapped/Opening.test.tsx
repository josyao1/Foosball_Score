// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Opening } from './Opening';

afterEach(()=>{cleanup();vi.useRealTimers();vi.unstubAllGlobals();});

it.each([true,false])('waits for Next, including reduced motion = %s',reduced=>{
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia',()=>({matches:reduced}));
  const {rerender}=render(<Opening player="josh"><main>Chapter one</main></Opening>);
  fireEvent.click(screen.getByText('Best viewed on a laptop'));
  fireEvent.keyDown(window,{key:'ArrowRight'});
  act(()=>vi.advanceTimersByTime(60_000));
  expect(screen.queryByText('Chapter one')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Next'}));
  expect(screen.getByText('Chapter one')).toBeTruthy();
  rerender(<Opening player="josh"><main>Chapter two</main></Opening>);
  expect(screen.queryByRole('button')).toBeNull();
});
