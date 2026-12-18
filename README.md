# Front Office

A browser-based pro football franchise management sim built with TypeScript, React, and Next.js. The initial league starts with all 32 active NFL franchises.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Run `npm run lint` and `npm run build` to validate the app.

## Franchise tools

- **Overview:** standings, cap space, next matchup, and week-by-week game simulation.
- **Team roster:** search, filter, add, edit, and remove players; player contracts update cap totals.
- **Contracts:** cap allocation and player contract commitments.
- **Trade market:** propose player-and-pick deals to CPU franchises, review incoming offers, and follow CPU-to-CPU trades. Player values reflect overall, age, experience, and recent production; pick values use the supplied draft chart. Rare trade requests can force a star's move for a substantial pick package.
- **Statistics:** sortable player leaders by passing, rushing, receiving, grouped defense, kicking, punting, and returns; team/franchise records by game, season, career, and playoff phase; coaching records.
- **League setup:** select a season and franchise, generate replacement current-season players before starting a save, adjust preseason and regular-season length, start week, Hall of Fame game, salary cap, team identities and colors, conferences, divisions, schedule formula, bye windows, game days, and playoff rules.
- **Franchise data and editor:** in League Setup → Team Setup, edit team identity, colors, historical records, and head coaches in the team table; select a team row to edit its roster. Choose from seven generated player portrait tones, edit names, numbers, and positions inline, or open Advanced to edit contracts, attributes, injury risk, and season/game records. Export team and roster CSVs or download editable templates for out-of-game editing. Team CSVs preserve stable team IDs; roster CSVs include player likeness selections and stats. Imports replace the corresponding dataset after validation.
- **Team logos:** upload a ZIP in Team Setup with raster images named for team short names (for example `GB.png`, `CHI.jpg`, or `SF.webp`). PNG, JPEG, and WebP files up to 1.5 MB each are accepted.
- **Schedule and playoffs:** generate or edit weekly matchups, set each team's randomized bye within a configurable window and weekly cap, inspect standings and playoff seeding, and simulate a configurable postseason bracket with optional reseeding.
- **Transactions:** review simulated game activity and access roster moves.
- **Draft and scouting:** follow generated college prospects through weekly performances, storylines, midseason team-need-driven mock drafts, scouting reports, the combine, College Player of the Year, and the seven-round Football draft. CPU selections consider roster needs, and drafted rookies join their team's roster.

Three prior seasons of player, team, and head-coaching history are generated when a league starts. Simulated games add player box scores and team/coaching records, while playoff games and championships are tracked separately. League records include wins, losses, titles, playoff appearances, and game/season production.

Draft classes contain up to seven prospects per active team, drawn from a pool of more than 100 real NCAA schools. College production, position-specific ratings, scouting ranges, combine measurements, potential ceilings, and rating-cap awards are tracked locally. Draft day opens after both the Football regular season and college season are complete; CPU picks can be simulated up to the user's next selection.

The initial team directory includes franchise locations, primary and secondary brand colors, and historical franchise records. Its regular-season win/loss/tie totals are through Week 14 of 2026; playoff appearances are through the 2025 season and its playoffs. Championship totals include Football, AFL, and AAFC league titles, counting a title shared with a Super Bowl win only once. Sources: [all-time NFL records](https://en.wikipedia.org/wiki/List_of_all-time_NFL_win%E2%80%93loss_records), [NFL playoff appearances](https://en.wikipedia.org/wiki/NFL_playoffs#NFL_playoff_appearances), [NFL championship history](https://en.wikipedia.org/wiki/National_Football_League_championships), and [NFL team color codes](https://teamcolorcodes.com/nfl-team-color-codes/).

The schedule generator rotates divisional and standings-position matchups across seasons, applies the configurable conference-opponent limit, randomizes team byes within the selected window and weekly maximum, and prioritizes divisional games in the final week when the alignment permits. The league setup supports uneven conferences and divisions; schedule generation currently requires an even total number of teams. Users can edit opponents, home/away status, and game days before the season begins.

Stat categories follow the organization of public ESPN NFL stats and Pro Football Reference record tables. Simulated player, game, coaching, and season statistics are generated locally; the app does not use a live stats feed.

Franchise changes are saved locally in browser IndexedDB, with legacy `localStorage` saves migrated on load; no account or server-side database is required for this prototype.
