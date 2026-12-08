// @vitest-environment jsdom
import { fireEvent, render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { FinishedGoalTimeline } from './FinishedGoalTimeline';

const comments = { loading: true, total: 0 };
vi.mock('../lib/useGameComments', () => ({ useGameComments: () => comments }));

function timeline(loading: boolean, total: number) {
  Object.assign(comments, { loading, total });
  return <FinishedGoalTimeline><summary>Goals</summary></FinishedGoalTimeline>;
}

it.each([0, 2])('sets the initial disclosure after loading %i comments and respects manual changes', total => {
  const view = render(timeline(true, 0));
  const details = view.container.querySelector('details')!;
  view.rerender(timeline(false, total));
  expect(details.open).toBe(total === 0);
  fireEvent.click(details.querySelector('summary')!);
  view.rerender(timeline(false, total + 1));
  view.rerender(timeline(false, total));
  expect(details.open).toBe(total !== 0);
  view.unmount();
});

it('keeps goals open if the reader expands them while comments load', () => {
  const view = render(timeline(true, 0));
  const details = view.container.querySelector('details')!;
  fireEvent.click(details.querySelector('summary')!);
  fireEvent(details, new Event('toggle'));
  view.rerender(timeline(false, 3));
  expect(details.open).toBe(true);
  view.unmount();
});
