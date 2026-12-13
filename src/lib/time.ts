const TIME_ZONE = 'America/Los_Angeles';

// Each format is constructed once, even for long lists of games and comments.
export function dateFormatter(options: Intl.DateTimeFormatOptions) {
  const formatter = new Intl.DateTimeFormat('en-US', {timeZone: TIME_ZONE, ...options});
  return (date: string | number) => formatter.format(new Date(date));
}

export const gameDate = dateFormatter({month:'short', day:'numeric', year:'numeric'});
export const gameTime = dateFormatter({hour:'numeric', minute:'2-digit', timeZoneName:'short'});
export const shortTime = dateFormatter({hour:'numeric', minute:'2-digit'});

const historyDay = dateFormatter({weekday:'short', month:'short', day:'numeric', year:'numeric'});
export const historyDate = (day:string) => historyDay(day+'T12:00:00Z');
