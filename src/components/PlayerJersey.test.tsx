// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { PlayerJersey } from './PlayerJersey';

afterEach(cleanup);

it('adds the original Frank headshot above his existing jersey in the player passport', () => {
  render(<PlayerJersey name="fRaNk" showHeadshot />);
  const jersey = screen.getByRole('img', { name: /frank.*jersey/i });
  expect(jersey.getAttribute('viewBox')).toBe('0 -58 100 166');
  const headshot = jersey.querySelector('image');
  expect(headshot?.getAttribute('href')).toBe('/frank-head.webp');
  expect(headshot?.getAttribute('y')).toBe('-58');
  expect(headshot?.getAttribute('x')).toBe('8');
  expect(jersey.querySelectorAll('path').length).toBe(5);
  expect(jersey.querySelector('text')?.textContent).toBeTruthy();
});

it('preserves the standard jersey icon for everyone else and non-passport uses', () => {
  const { rerender } = render(<PlayerJersey name="Frank" />);
  let jersey = screen.getByRole('img');
  expect(jersey.querySelector('image')).toBeNull();
  expect(jersey.getAttribute('viewBox')).toBe('0 0 100 108');
  rerender(<PlayerJersey name="Brooks" showHeadshot />);
  jersey = screen.getByRole('img');
  expect(jersey.querySelector('image')).toBeNull();
  expect(jersey.getAttribute('viewBox')).toBe('0 0 100 108');
});
