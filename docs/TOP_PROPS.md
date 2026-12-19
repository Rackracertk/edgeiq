# NBA and NFL Top Props

The Top Props destination is independent from Player Props / Find your edge.
It automatically loads the selected ET slate, current roster, current injury
report, completed-game history, and the existing owner-authorized sportsbook
snapshot. It refreshes the schedule, roster, injury and quote sources every
minute while open. The board covers NBA full-game over/under counting stats
with an emphasis on overs that match player skill and favorable defense.

## Selection

- Only upcoming pregame fixtures and current roster player identities. Exclude
  unavailable and risky injury listings (including questionable/doubtful).
  Unavailable injury feeds are explicitly labeled.
- Require at least ten current-team appearances, stable L5 minutes (at least
  twelve, no more than a 20% drop versus the recent baseline), and a stat in
  the upper half of the same-position peer population.
- Use matching-category G/F/C opponent allowance ranks based on qualifying
  18+ minute appearances. Require A/B and above-league average allowance.
  Source positions are broad groups, not inferred point/shooting guard splits.
- Strong angles require 3/5 and 6/10 overs and at least 55% over the latest
  10–20 valid appearances. The lower-support watchlist requires the same
  role and matchup evidence but 2/5, 5/10 and 45% over recent appearances.
  Expose players with no qualifying angle rather than fabricate a pick.
- Rank evidence (not probability): 45 form, 25 matchup, 15 role, 15
  sample/minutes stability. One angle per unique roster player; strong angles
  first, then qualifying standard market over unquoted research, then score.

## Lines and markets

All quote IDs must be exact whitelisted full-game standard markets. An
observed line needs both sides at the same book, observed in the last
15 minutes (within 5 minutes of each other) and a balanced no-vig market
(35–65%, prices no more than 220 in magnitude). Choose the most balanced
line per book, then consensus across distinct books. Reject alt keys,
partial-game keys, missing data and lines materially below normal output.
The displayed price is explicitly associated with the best observed book.

If a fresh standard quote is not available, a neutral reference is fixed
near the midpoint of the recent median/mean, rounded to a half-point, with
category floors and a lower bound of 80% of recent mean. It is not chosen
by maximizing historical hit rate, not verified market price, not a quote,
and never labeled as one. A dedicated verified-lines-only filter exists.
The current production odds snapshot is stale; the owner must resume the
authorized provider publication for real standard quotes to populate.
No extra provider credits are consumed by the page. A research score is
not a calibrated likelihood, recommendation of a wager, or guarantee.

## Navigation

Click "Why this prop?" to see the evidence, then "Open player analyzer" to
preselect the player, game, stat, over side and exact analysis threshold in
the original advanced analyzer. Search by player or team, filter stat and
line sources, and expand watchlist or unqualified players to see coverage.

## NFL mode

Choose NFL on the Top Props page. NFL ranks the strongest supported angle per current-roster player from the published completed-game NFL cache, with a pregame-only slate. The model requires eight current-team appearances, at least five recent opportunity observations, and a stable position-specific workload (passing attempts, carries, targets, tackles or kicking points). Positional comparisons use quarterback, running back, wide receiver, tight end, defensive line, linebacker, defensive back and kicker groups. Each opponent's stat allowance is based on observed per-position game totals (longest-play categories use per-game maximum), with at least four games and ten comparable defenses. Historical positions come from the box score or a same-team current roster match; unknown values are never filled with zero. L5, L10 and up-to-20 observations, actual counts, matchup allowance, role and availability are visible. Standard verified quotes must meet the existing quote gates. Benchmarks near typical recent production are not book lines. The daily publisher refreshes the NFL history file alongside existing rosters and game research. The player analyzer receives the exact player, category and threshold from an expanded card.
