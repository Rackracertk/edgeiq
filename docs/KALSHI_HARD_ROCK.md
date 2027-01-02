# EDGEIQ source-scoped market board
Reviewed December 25, 2026. The public app now opens one market research board, with a Kalshi / Hard Rock Bet selector, games, player search, team/position filters and one row per matched athlete that opens a dedicated research page. Historical hit-rate sorting replaces the cluttered standalone Top Props interface. Account, membership gate, injury center and live box-score research remain accessible. The legacy analytics modules remain in the repository to keep data publishers and existing research calculations compatible.

## Market type source register
The narrowed list in `src/analytics/sportsbookMarkets.ts` describes documented market types, not a guarantee of any player, event, threshold, settlement rule or location's current offering. Where source pages describe a sport generally, league coverage is intentionally conservative.
- Kalshi's sports component categories: https://help.kalshi.com/en/articles/17184676-sports-prop-combo-market-component-legs-liquidity-incentive-program
- Kalshi NBA combined scoring markets: https://kalshi.com/combos/basketball/nba/pts-reb-ast
- Kalshi NFL combined rushing/receiving and interceptions: https://kalshi.com/combos/football/nfl/rush-rec-yards and https://kalshi.com/combos/football/nfl/passing-interceptions
- Kalshi NFL receiving yards / touchdowns and market-specific rules: https://kalshi.com/markets/kxnflrecyds/pro-football-receiving-yards/kxnflrecyds-26dec25bufden
- Hard Rock NBA market types: https://www.hardrock.bet/sportsbook/basketball/nba/
- Hard Rock NFL market types: https://www.hardrock.bet/sportsbook/football/nfl/
- Hard Rock NFL examples (attempts and sacks): https://www.hardrock.bet/news/best-nfl-player-props-for-christmas-eve-christmas-day-with-ariel-epstein/ and https://www.hardrock.bet/news/eagles-vs-cowboys-best-player-props-td-bets-odds-for-thanksgiving-game/
- Hard Rock baseball: https://www.hardrock.bet/sportsbook/baseball/mlb/
- Hard Rock basketball, baseball, hockey and soccer: https://www.hardrock.bet/news/a-football-fans-guide-to-betting-the-offseason/
- Hard Rock fight outcomes: https://www.hardrock.bet/sportsbook/ufc-odds/

Unsupported/fantasy/raw tracking categories are not shown on the public board; historic box-score fields remain available internally for analytics. Some documented event props lack a suitable historical settlement series (e.g. first scorers, anytime touchdowns, special fight outcomes); the app does not infer a result from incomplete box-score fields. NBA/NFL published history supplies data when available, while selecting other matchups loads supported observations from recent ESPN completed games as available. An empty sample is shown as missing, not zero.

## Price source and operation
The existing manual odds workflow on `main` invokes the production branch script `scripts/publish-major-odds.mjs`. Its bookmaker parameter is now limited to `hardrockbet,hardrockbet_fl,kalshi`. This is a targeted request rather than the old US region request, and the published output and public UI both reject other books and unsupported markets. Florida-specific quotes are kept distinct and explicitly labeled. Coverage and pricing depend on provider entitlement, sport, event, actual source availability and remaining credits.
Provider list: https://the-odds-api.com/sports-odds-data/bookmaker-apis.html
Provider request/quota rules: https://the-odds-api.com/liveapi/guides/v4/

No credentials added to client code. Do not trigger quota-consuming requests until the owner confirms the provider's commercial display rights using the existing workflow input. The public board retains the 15-minute exact-match freshness limit and does not invent a quote when the provider has none. Hard Rock prices are American odds. Kalshi provider-normalized odds remain American odds explicitly labelled as provider odds. For integer counting stats, only exact half-point O/U markets may be presented as equivalent Yes/No milestones (e.g. Over 19.5 = 20+ Yes); whole-point O/U may push and are not transformed.

An optional authorized native Kalshi export may be published as `public/edgeiq-kalshi-markets.json`. Its schema:
```json
{"schemaVersion":1,"source":"Kalshi","generatedAt":"<ISO observation time>","markets":[{"sport":"NBA","eventId":"<exact ESPN fixture ID>","marketId":"points","participant":"<athlete name>","threshold":20,"yesCents":null,"noCents":null,"observedAt":"<ISO observation time>","status":"open","ticker":"<exact contract ticker>"}]}
```
Only valid open, fresh, event-matched market rows with actual native cents are rendered. No native export is bundled or implied connected. A valid native export takes precedence over the same participant, market, threshold and side in provider-normalized prices; otherwise the existing authorized odds snapshot supplies available quotes. Kalshi API reference: https://docs.kalshi.com/getting_started/making_your_first_request. Confirm data display rights before publishing native data.

## Validation
`npm run build`, `npm run lint`, `npm test`. Tests exercise the narrower source catalog, source isolation, line conversion and freshness, push handling, and missing observations. The live deployed price feeds are not validated merely by a passing build.

## Dedicated player research workspace
Selecting a player opens a full research page rather than an inline expansion. The player remains selected while switching eligible source-specific prop tabs. The chart and visible game log have synchronized L5, L10, L20 and All windows; NBA/NFL also expose H2H when the scheduled opponent has a recognized team identity. H2H is based solely on matching observed opponents, not projections. The plot uses one signed scale for the zero baseline, actual game values and entered or quoted reference line, including negative yardage. A single distinct fresh quoted line can be preselected; multiple alternative lines require selection. Manual lines remain clearly differentiated from actual quotes. The mobile plot and game log scroll independently when necessary. The NBA/NFL player portraits reuse the existing ESPN ID-based image convention, with initials when not available.


## NBA and NFL research line views

The Player props board includes **Favorable lines** and **+ Money** views, scoped to the current league, slate date, matchup and selected platform. Neither view combines sources or manufactures alternate lines. Favorable requires 4/5 and 7/10 recent hits; + Money requires 3/5 and 6/10, and only American +100 or better or actual native Kalshi prices of 50¢ or below. Both require ten completed observed games with the current team, fresh history (36 hours), a recent available injury report, and exact upcoming-game quotes observed within 15 minutes. Known injury risks, adverse positional allowances, and adverse H2H samples of at least three observed games are excluded. Missing matchup samples are labeled rather than inferred. First-event or other markets without complete settlement history are not ranked. L20 and H2H display the actual available sample. Clicking a line opens the player research view at its exact threshold and side. One strongest supported line per player per game is shown, ranked by recent form and matchup context; this is descriptive research, not a probability or guaranteed result. The price break-even figure is derived from the offered price (native Kalshi before fees). No additional odds API calls or credentials are required by the views.


### Odds outage fallback

When the authorized odds snapshot is empty, expired, missing a supported platform, or has no qualifying offers for a matchup, the NBA/NFL views display separate **historical research benchmarks**. These are never MarketOffers, never counted as quoted prices, and never presented as confirmed +money lines. One fixed threshold per documented numeric market is calculated using the mean/median midpoint of up to 15 earlier current-team recorded appearances, excluding the newest five; the exact line is not tuned for recent hits. The same 4/5 and 7/10 or 3/5 and 6/10 form gates apply. The displayed count distinguishes quoted offers from references. In + Money, unpriced benchmarks are only a price-check watchlist. A player research card can be opened to enter and assess the exact real line and actual manually observed price without promoting it to a feed-verified quote.

Reference cards remain available if the injury check is unavailable, with the availability warning shown; a recent injury status still excludes known risks. If an entire team roster could not be loaded, the board may research players observed with that team in recent completed NBA (eight days) or NFL (sixteen days) games. Such players are explicitly marked roster unconfirmed and ineligible for quoted recommendations until a current roster confirms them. No current market prices or roster assignments are fabricated. Current quotes retain the existing 15-minute source and exact event/market/player gates, and no new API credits are consumed.
