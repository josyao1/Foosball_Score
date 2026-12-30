/** Curated release notes, newest first. See docs/changelog.md before adding entries.
 * Historical dates are Pacific commit dates from the production branch. */
export type ChangelogEntry = {
  id: string;
  date: string;
  title: string;
  bullets: string[];
  links?: { label: string; to: string }[];
  commits: string[];
};
export const changelog: ChangelogEntry[] = [
  {
    id: 'the-crown', date: '2026-12-18',
    title: 'The Crown',
    bullets: [
      'Beat the reigning holder in singles to take the crown. Follow the League, D1, D2 and Non-Andrew titles separately.',
      'Open any reign to see the game that won it and every successful defense.',
    ],
    links: [{ label: 'Follow the crown', to: '/the-crown' }],
    commits: [],
  },
  {
    id: 'seasons', date: '2026-12-17',
    title: 'Season 1 starts January 1',
    bullets: [
      'At midnight Pacific on January 1, 2027, Andrew starts at 1,650 Elo, everyone else in D1 at 1,500 and D2 at 1,400. Open Elo to preview the Solo, Team and All games standings.',
      'Aiden and Frank both join D1. Further promotion and relegation decisions are on hold. Switch to Season 0 on Elo or Divisions to see the final standings.',
      'Every game and career stat stays on the books. Both recaps appear on Home for 12 days. After launch, find your Season 0 Wrapped in My profile and League Wrapped in League stats.',
    ],
    links: [{ label: 'Preview the reset', to: '/elo' }],
    commits: [],
  },
  {
    id: 'daily-shot', date: '2026-12-17',
    title: 'Take your Daily Shot',
    bullets: [
      'Everyone gets the same table and five possessions to score in the gold net. A new table arrives at midnight Pacific.',
      'Slide a rod to aim, tap a teammate to pass, or bank one off the wall. You can keep playing a rebound you can reach.',
      'Your first finish counts. Fewest possessions wins, then fewest completed passes on the scoring possession, then fewest kicks overall.',
    ],
    links: [{ label: 'Play Daily Shot', to: '/daily-shot' }],
    commits: [],
  },
  {
    id: 'forum', date: '2026-12-17',
    title: 'Talk tactics in the Forum',
    bullets: [
      'Start a discussion, share a highlight, or break down a play in Film study. Attach a finished game, pick a goal, or link a video.',
      'Tap a preview to open the full discussion. Mention teammates with @, reply with emotes, or copy a link. The new-post indicator follows your selected profile across devices.',
      'Edit or delete your posts and replies from the browser you used to write them. Deleting a post leaves the replies in place.',
    ],
    links: [{ label: 'Open the forum', to: '/forum' }],
    commits: ['f5db56c', 'f41edac', '82f12f6', 'a271ac9', 'cb20c91'],
  },
  {
    id: 'doubles-tournaments', date: '2026-12-09',
    title: 'Run a doubles tournament',
    bullets: [
      'Choose Doubles when creating a tournament. Pick partners yourself, shuffle the players, or balance teams by pairing the highest Elo with the lowest.',
      'Set the bracket seeds separately, choose single or double elimination, and start now or schedule for later. You can swap partners until play begins.',
      'Track titles and streaks in the new Duos standings, both individually and with each partner. Solos keeps its own records.',
    ],
    links: [{ label: 'Open tournaments', to: '/tournaments' }],
    commits: ['f3299e2', 'b291a0e', 'ae02d76'],
  },
  {
    id: 'tournaments', date: '2026-12-07',
    title: 'Run a singles tournament',
    bullets: [
      'Choose single or double elimination, seed by Elo, shuffle or set the order yourself, and pick a series length for each round.',
      'Jump into your tournament from Home. Start games from the bracket to advance, tap a score to revisit a game, and see the final standings when a champion is crowned.',
      'Regular rivalry games stay outside the bracket. Tournament games count toward league stats and Elo unless the players start with unequal handicaps.',
    ],
    links: [{ label: 'Open tournaments', to: '/tournaments' }],
    commits: ['eff1055', 'db33c11', '43b0620', 'fbd8645', '6bcf355'],
  },
  {
    id: 'game-comments', date: '2026-12-06',
    title: 'Join the conversation',
    bullets: [
      'Comment and reply during live games, with a shared conversation for spectators and the scorer—even in full screen.',
      'Conversations stay with the finished game, preserving the score and match time behind each comment.',
      'Use your existing player profile, with no login required. Edit or delete your own comments from the browser where you posted them.',
    ],
    commits: ['c2c4e0e'],
  },
  {
    id: 'record-book-and-live-controls', date: '2026-12-06',
    title: 'Open the league’s Record book',
    bullets: [
      'Turn through match records, scoring feats, standout player weeks, and league milestones, with record holders and the games behind each achievement.',
      'Scorigami now lives in League Stats, alongside weekly, monthly, and all-time scoring charts. Navigation groups matchups, standings, and the league archive together.',
      'Live games gain an expandable Elo stakes preview, sharper goal animations, and a Manage goals panel for correcting scorers, teams, and goal types or deleting an entry.',
    ],
    links: [{ label: 'Open the Record book', to: '/record-book' }, { label: 'Explore league stats', to: '/league-stats' }],
    commits: [],
  },
  {
    id: 'league-history', date: '2026-12-04',
    title: 'The moments that made the league',
    bullets: [
      'League History brings milestones, player debuts, first 1v1 victories, new scorelines, and broken records into one timeline.',
      'Explore rivalry milestones and the first Division 2 win over Division 1, with category filters and links to the games behind each moment.',
      'Past moments are filled in automatically from completed games, and the archive grows as the league plays.',
    ],
    links: [{ label: 'Explore league history', to: '/league-history' }],
    commits: [],
  },
  {
    id: 'compare-and-rating-insights', date: '2026-12-03',
    title: 'Go head to head with Compare',
    bullets: [
      'Compare two players side by side: head-to-head results, scoring styles, division records, and performance against common opponents.',
      'Switch between totals and per-game stats, with solo and team views and weekly, monthly, or all-time filters.',
      'Preview the Elo stakes of a matchup and explore the factors behind rating changes. Find major releases in the new Changelog under History.',
    ],
    links: [{ label: 'Compare players', to: '/compare' }, { label: 'Explore Elo', to: '/elo' }],
    commits: [],
  },
  {
    id: 'live-awareness-and-match-setup', date: '2026-12-03',
    title: 'Stay connected to the table',
    bullets: [
      'The Tabletalk Live Chrome extension shows a quiet LIVE badge when a game is underway. Click it to watch.',
      'Start a matchup by choosing 1v1, 1v2, or 2v2, then tap player jerseys to fill the teams in order.',
      'Live games now show their spectator count.',
    ],
    links: [{ label: 'Download Chrome extension', to: '/downloads/tabletalk-live.zip' }, { label: 'Find a rivalry', to: '/rivalries' }],
    commits: ['054738a', 'd5e4073'],
  },
  {
    id: 'league-stats', date: '2026-12-02', title: 'The league, in detail',
    bullets: [
      'League Stats brings together scoring totals, rung breakdowns, special goals, and activity by day and time.',
      'Explore all time, this week, or this month, then browse the goal wall: one ball for every goal, with a jersey for each recorded scorer.',
    ],
    links: [{ label: 'Explore league stats', to: '/league-stats' }], commits: ['1f67e03'],
  },
  {
    id: 'elo-and-player-profiles', date: '2026-12-02', title: 'Elo rankings and full player profiles',
    bullets: [
      'Overall, solo, and team ratings account for opponent strength, game format, and winning margin.',
      'Follow weekly movers, the biggest rating swings, and each player’s rating history.',
      'Dedicated profiles bring together form, matchups, achievements, personal bests, and scoring efficiency. A new sidebar makes room for every page.',
    ],
    links: [{ label: 'See the rankings', to: '/elo' }, { label: 'My profile', to: '/profile' }], commits: ['c0ebe80', 'cd886de'],
  },
  {
    id: 'personal-home', date: '2026-12-02', title: 'A Home page built around you',
    bullets: [
      'Your weekly record, latest result, career milestones, and Elo movement now have a home together.',
      'Recent trends track scoring pace, goal share, and where your goals come from.',
      'Solo goals per minute joins the leaderboard, measuring scoring output against actual playing time.',
    ],
    links: [{ label: 'Go to Home', to: '/' }], commits: ['84e5e2b', '5e757e0', 'c0ebe80'],
  },
  {
    id: 'live-spectating', date: '2026-12-01', title: 'Watch games as they happen',
    bullets: [
      'A dedicated spectator view follows the live score without exposing scoring controls.',
      'Goal animations reflect the scoring rung and special shot type, with a live goal feed alongside the action.',
    ], commits: ['76273dd', '8fd5a9e', '9f449e2', '57269d0'],
  },
  {
    id: 'leaderboards-and-divisions', date: '2026-11-30', title: 'Leaderboards and division matchups',
    bullets: [
      'Compare weekly, monthly, and all-time leaders across solo wins, team wins, goals, and more.',
      'Explore records across divisions, performance against your own division, and the closest upset attempts.',
      'Open a division record to see the games behind it.',
    ],
    links: [{ label: 'Leaderboard', to: '/leaderboard' }, { label: 'Divisions', to: '/divisions' }], commits: ['94785f3', '96e7f0e', 'd0ee24e', 'b169e99'],
  },
  {
    id: 'slack-results', date: '2026-11-19', title: 'Final scores arrive in Slack',
    bullets: [
      'Completed games automatically post their result, playing time, and a link back to the match in the league’s Slack channel.',
    ], commits: ['ec5831d', '91b55e0', '436968f'],
  },
  {
    id: 'home-and-game-history', date: '2026-11-17', title: 'Your week, and every game before it',
    bullets: [
      'The first personal Home dashboard brings your activity and featured weekly matchups together.',
      'A dedicated game-history page makes past results easier to find and revisit.',
    ],
    links: [{ label: 'Browse game history', to: '/games' }], commits: ['64914f1', '9485ba5'],
  },
  {
    id: 'chemistry-and-match-tickets', date: '2026-11-12', title: 'Partner chemistry and match tickets',
    bullets: [
      'Compare your results and scoring contributions with different partners and opponents.',
      'Share a match ticket with the final score and its standout moments.',
      'Personalize your player appearance with editable jersey settings.',
    ],
    links: [{ label: 'Explore players', to: '/players' }], commits: ['48694cc'],
  },
  {
    id: 'table-scoring-and-jerseys', date: '2026-11-10', title: 'A new look at the table',
    bullets: [
      'Fullscreen table scoring puts both sides and all four rungs within reach.',
      'College-colored jerseys give players a recognizable identity across the app.',
      'Pause a game without adding the break to its playing time.',
    ], commits: ['49309a6', 'cf43ad6', 'f307252'],
  },
  {
    id: 'individual-team-scoring', date: '2026-11-04', title: 'Individual credit in team games',
    bullets: [
      'Team positions identify the player behind each goal, bringing individual scoring into team matches.',
      'Create players in the roster and earn achievements for team play.',
    ], commits: ['9ab2672'],
  },
  {
    id: 'player-passports', date: '2026-11-03', title: 'Player passports and achievements',
    bullets: [
      'Player passports introduce personal statistics, mastery levels, and a collection of earned achievements.',
      'Choose a persistent profile and see newly earned achievements after a game.',
    ],
    links: [{ label: 'Meet the players', to: '/players' }], commits: ['88400c5'],
  },
  {
    id: 'scorigami-and-hall-of-fame', date: '2026-11-02', title: 'Score discoveries and memorable games',
    bullets: [
      'Scorigami maps the league’s recorded scorelines and opens the games behind each result.',
      'The Hall of Fame celebrates standout matches with a ranked collection of memorable games.',
    ],
    links: [{ label: 'Scorigami', to: '/league-stats#scorelines' }, { label: 'Hall of Fame', to: '/hall-of-fame' }], commits: ['3048731', '9a72f7c'],
  },
  {
    id: 'momentum-replay', date: '2026-10-28', title: 'Replay the momentum',
    bullets: [
      'Revisit a game goal by goal with momentum playback and scoring breakdowns.',
      'See how each rung and special goal contributed to the result.',
    ], commits: ['948dd65'],
  },
  {
    id: 'launch', date: '2026-10-26', title: 'Welcome to Tabletalk',
    bullets: [
      'Shared rivalry tracking, live scoring, and saved game results arrive for the IXL foosball league.',
      'Goal breakdowns and rivalry records capture the story beyond the final score.',
    ], commits: ['8461187', '87897e2', '9a30d82', '4ef56bb'],
  },
];
