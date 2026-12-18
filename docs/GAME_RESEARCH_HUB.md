# NBA game research hub

The default NBA Player Props destination now opens the matchup-by-matchup research hub, retaining the existing sportsbook market board and advanced analyzer. Non-NBA research, injury, game-line, account and Live Edge routes continue using their existing implementations.

## Data definitions
- Game schedule and current/historical box scores: ESPN. Published NBA player history and roster JSON are the shared data feeds, not synthetic values.
- Last 5/10: up to the last five/ten unique completed player appearances before the selected game's tipoff, with category-specific sample counts. DNPs aren't zero. Missing values are excluded from averages and over/under counts. Ties are pushes.
- Current rosters: only a recent verified roster publication or a successful per-team roster response; do not infer current teams from previous game logs.
- Lineups: five explicitly flagged starters in an in-progress/completed game's provider box are confirmed. Upcoming starter groups are projections based on previous confirmed starts and recent same-team average minutes, excluding unavailable players when injury information is available. If no adequate history exists, projections remain partial. Bench is the remaining roster, not a guarantee of playing time. Historical rosters come from game box scores.
- Opponent position grades: historical opponent allowed-per-appearance rank within broad G/F/C groups, qualifying appearances of at least 18 minutes, at least 8 appearances over 3 games, and at least 10 eligible defenses. Grades A through F are quintiles of allowance with ties handled by midpoint; A means more of the selected stat historically allowed, not an outcome probability. Defense evidence uses only games before the selected Eastern slate date. Team allowed/game ranks use the existing complete-box defense calculation.
- Market refs: existing authorized published prices, matched by event, category and player name; current observations no more than 15 minutes old. Custom lines are optional descriptive references, not sportsbook quotes.
- Publication freshness, injury-source availability and partial/unavailable data are visible in the interface.

Verification: `npm run build` and `npm test`; new tests cover no look-ahead, missing stats, push handling, lineup classification and minimum matchup-grade sample coverage.
