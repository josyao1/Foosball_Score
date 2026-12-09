import type { Tournament } from './tournaments';

export function isTournamentScheduled(t: Pick<Tournament, 'starts_at'>, now = Date.now()) {
  return !!t.starts_at && Date.parse(t.starts_at) > now;
}

export function tournamentStartLabel(value: string) {
  return new Date(value).toLocaleString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  });
}

export function localDateTime(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
