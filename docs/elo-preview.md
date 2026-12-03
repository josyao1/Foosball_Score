# Schedule-adjusted Elo preview

The `/elo` page uses Elo-scale ratings from a regularized, weighted Bradley–Terry fit. It replaces the initial chronological Elo implementation. Ratings are derived from existing game history; no ratings or game data are written to the database and no Slack messages are sent.

## Why the model changed

A chronological update only evaluates a match against the ratings known at that moment. Later evidence about an opponent does not revisit that earlier result. Joint fitting allows opponent chains to inform the same final ratings and removes game-order sensitivity. It does not guarantee any named player a particular rank or force every head-to-head winner above the loser.

## Objective and initial settings

For each player x = (rating − 1500) / (400 / ln(10)). The negative log posterior is:

    0.5 * precision * sum(x²)
    + sum(gameWeight * (log(1 + exp(z)) − outcome * z))

where precision = ((400 / ln(10)) / 200)², outcome = 1, 0.5, or 0, and z is mean(team A x) − mean(team B x) + 100 * (size A − size B) / (400 / ln(10)).

Game weight is 1 for 1v1, 0.5 for 2v2, and 0.25 for 1v2. A decisive win multiplies that by 1 + clamp((margin − 2) / 8, 0, 1). Draws use 1×. The weights and 100-point team-size offset are initial modeling assumptions, not empirically validated league parameters. The prior keeps sparse and disconnected schedules finite and closer to 1500. There is no provisional K bonus or provisional label.

Newton optimization with a Cholesky solve and backtracking minimizes this strictly convex objective. Full precision is retained internally. Displayed ratings use one decimal and share ranks at that precision.

## Eligibility and records

A completed, active 1v1 is required to appear in any Elo table. This is an eligibility rule, not a name ban: Alex and Emos qualify automatically if they play a 1v1. Hidden team-only players still participate in the model so their opponents' games are not discarded.

All / Solo (strict 1v1) / Team (1v2 and 2v2) are independent fits. Record columns always show all-time strict 1v1 and strict 2v2 records. Uneven games are listed separately in player details and never folded into 2v2 records.

## Weekly movement and game effects

For historical changes, refit each prefix in finish-time order, with start time and ID as deterministic tie-breakers. Each game's before/after values use only results available at that finish. Future games do not leak backward into historical snapshots. Correcting/deleting an old result recalculates subsequent history.

Weekly change is current fitted rating minus the fit before Monday midnight Pacific. This includes indirect changes caused by opponents' results, even when a player did not play this week. Their mover card says “Opponent results”; rating-history entries distinguish indirect updates. The finished-game panel shows all participants' changes. Ratings do not reset weekly.

## Profile and navigation

Matchups show three rivalries per page and a paginated partner/opponent picker with a focused detail panel. Achievement rarity counts unique active owners. Hall of Fame appearances mean participation in the current global top 20, including losses.

Rung goals/minute and dunk/bank rates use timed solo-side games, including 1v2. Teammate games contribute neither goals nor time. Zero-goal solo games contribute time. Own goals are excluded from scoring and combos count in both dunk/bank rates. These measure output, not shot accuracy or time spent on a particular rung.

Desktop sidebar rows use 36px spacing and tighter groups to fit common laptop heights. Phone menu rows retain 48px targets. Game history lives under History; Divisions and Players have distinct icons.

## Validation limits

Automated checks cover independent optimizer reference solutions, result-order invariance, transitive opponent updates, blowout caps, eligibility, format records, indirect weekly movement, corrections, UI interactions, and phone/laptop CSS rules. jsdom cannot verify rendered pixel geometry. An authorized read-only comparison of mild recency weighting against 180 league results produced no rank changes; that experimental weighting was not applied. The current model has not been empirically validated as more predictive.
