// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { withLeagueAccess } from './LeagueAccess';

const roots: Root[] = [];
function visit() {
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  roots.push(root);
  const start = vi.fn(() => root.render(<p>League content</p>));
  act(() => withLeagueAccess(root, start));
  return start;
}

function submit(password: string) {
  fireEvent.change(screen.getByLabelText('League password'), {target: {value: password}});
  fireEvent.click(screen.getByRole('button', {name: 'Enter'}));
}

afterEach(() => {
  vi.restoreAllMocks();
  act(() => roots.splice(0).forEach(root => root.unmount()));
  document.body.replaceChildren();
  localStorage.clear();
});

it('holds back the app until the correct password, then remembers future visits', () => {
  const start = visit();
  expect(start).not.toHaveBeenCalled();
  expect(screen.getByRole('img', {name: 'Dunk goal'})).toBeTruthy();
  submit('foos');
  expect(screen.getByText(/incorrect password/i)).toBeTruthy();
  expect(screen.getByText('Andrew abuses people with this shot type.')).toBeTruthy();
  expect(screen.getByRole('img', {name: 'Dunk goal'})).toBeTruthy();
  expect(start).not.toHaveBeenCalled();
  expect(localStorage.length).toBe(0);
  submit('DuNk');
  expect(start).toHaveBeenCalledTimes(1);
  expect(visit()).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText('League password')).toBeNull();
  localStorage.clear();
  expect(visit()).not.toHaveBeenCalled();
});

it('still allows the current visit when storage is blocked', () => {
  const blocked = () => { throw new Error('Storage blocked'); };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
  const start = visit();
  submit('DUNK');
  expect(start).toHaveBeenCalledTimes(1);
  expect(visit()).not.toHaveBeenCalled();
});
