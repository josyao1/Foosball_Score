// Shared by the division roster and Elo reset. Games belong to the season
// in which they finish, including games that straddle midnight Pacific.
export const SEASON_ONE_DAY = '2027-01-01';
export const SEASON_ONE_START = Date.parse(SEASON_ONE_DAY + 'T00:00:00-08:00');
