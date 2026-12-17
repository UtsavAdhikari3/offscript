# OffScript Broadcast Studio

A local sports control room and read-only OBS scoreboard. React, TypeScript, Vite, Tailwind CSS, Express, Socket.IO, Framer Motion, Lucide, Zod, and atomic JSON persistence. No account, API key, subscription, or external database is required.

## Run

Install **Node.js 22.18 or newer** (Node 24 LTS recommended), then run these commands from this directory:

```sh
npm install
npm run dev
```

- Control room: **http://127.0.0.1:3000/control**
- OBS scoreboard: **http://127.0.0.1:3000/scoreboard**

`npm run dev` starts Express and Vite together on port 3000. Vite uses port 3001 for its development hot-reload connection. You do not need two terminals. `/` redirects to `/control`; there are exactly two primary frontend pages.

For broadcasts, use the production build:

```sh
npm run build
npm start
```

Production serves both pages, the API, and Socket.IO from **127.0.0.1:3000**. Keep the terminal running. Stop it with Ctrl+C. On Windows, after building, you can optionally start it without a visible terminal:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-background.ps1
```

That helper records its process ID in `data/server.pid` and logs in `data/server.log` and `data/server-error.log`. Stop that specific process with `Stop-Process -Id (Get-Content data/server.pid)`.

## Control workflow

1. Choose a sport, source, and discovered competition. An empty date means the provider's latest available feed; that feed can contain an earlier matchday. Choose a date to request that day. OpenLigaDB's date filter is limited to its current matchweek.
2. Search teams or competition names, filter All / Live / Upcoming / Final, and use the pagination controls. Selecting a match changes **preview only**.
3. Choose Automatic, Manual, or Overrides in the score desk. Configure the layout, colors, scale, elements, delay, and automatic polling in the settings panel. Settings have their own internal scroll area; the page itself stays fixed.
4. Use **Publish to Stream** to publish a snapshot. The Preview / Program tabs let you inspect your pending edit and actual output separately.
5. In Automatic mode, the published match continues updating from the backend's shared poller. Manual scores and settings require another explicit publication. This avoids accidentally sending an unfinished edit to OBS.

**Hide / Show**, **Freeze / Resume**, and **Reset** affect the current broadcast immediately. Freeze cancels pending delayed updates and holds the audience score; Resume catches up. Reset clears the audience output while retaining the editable preview. Clear selection clears only the preview. Refresh applies to whichever Preview / Program tab is active and respects provider cache/backoff limits. It cannot bypass rate limits.

Overrides lock changed **groups** (`teams`, sport `data`, status, result text, events, venue, competition), rather than individual numeric properties. Locked groups are shown in Overrides mode. Provider updates can change other groups but cannot replace locked ones. Release overrides, refresh the preview, and publish to restore automatic values. Switching to Automatic alone does not discard an existing lock.

Two control windows share revisions. If both edit concurrently, an outdated write is rejected and the window resynchronizes instead of silently overwriting the newer edit.

## Manual scoring

Click **Create manual match** for the currently selected sport, then **Edit details**. All eight sports can operate entirely offline. Demo is a separate explicit action; demo output carries a visible DEMO badge and sample-data attribution. Provider outages never load demo scores.

### Cricket

See the [cricket studio guide](docs/CRICKET.md) for camera coordinates, format settings, data coverage and the delivery editor.

- Edit both teams' runs, wickets, **integer legal-ball totals**, innings, batting team, format, ball limit, target, extras, batters, striker, bowler/figures, partnership, recent balls, and result.
- Six legal deliveries make an over. 119 legal balls is `19.5`, not 19.5 decimal overs. The editor shows the over equivalent beside the legal-ball input.
- Dot, 1, 2, 3, Four and Six record a legal ball. Wide, No-ball, Byes, Leg byes and Wicket open a detail form. Confirm the runs, dismissal and bowler credit as applicable.
- Odd runs change ends. A completed over changes ends again. Enter the next bowler's name and figures in Edit details, or clear an unknown bowler. Quick scoring stops at the wicket limit, ball limit or target.
- Use the arrow labeled Innings to archive the score and choose the next batting side, target and legal ball limit. Test matches use a blank limit.
- Undo retains up to 100 preview operations during the current server session. Undo also restores the previous override locks. Publish again if you want an undo to reach the audience.

### Football

Use each team's +1 / −1 goal buttons. Edit the clock minute, first half / halftime / second half / extra time / penalties / full time, yellow/red cards, possession, shots, shots on target, corners, and event text. The clock start/pause button acts on the preview; publish to apply it. A running published manual clock interpolates from its server timestamp.

### Basketball and tennis

Basketball offers −1, +1, +2, +3, quarter, remaining clock seconds, start/pause, period scores, and leader text. Quick point adjustments update the current quarter. Direct editing of the total and period scores is independent, so an operator can correct either.

Tennis supports player names, points, games, sets, set-by-set scores, serving player, tiebreak indicator, and duration. Points and completed sets are entered explicitly; this is a score editor rather than an automatic tennis umpire.

### Formula 1 and other sports

Formula 1 has a classification table, session, lap/clock, and result text. Enter `driver name | gap` on each line to set the order. Compact layouts show the leading three drivers; full shows the leading ten. NFL, hockey, and baseball have score adjustments, period/inning, clock, situation text, and event lists. They do not automatically adjudicate sport rules such as downs, outs, or penalties.

## OBS setup

1. Add **Sources → Browser** in OBS Studio.
2. Paste `http://127.0.0.1:3000/scoreboard` (or use Copy OBS URL).
3. Set width **1920**, height **1080**. 1280×720 also works.
4. Leave “Shutdown source when not visible” off for continuous updates. If enabled, the source will still recover the latest published state when it opens again.
5. The scoreboard has no menus, buttons, inputs, scrollbars, embeds, advertisements, or video. System fonts avoid external font requests. Optional team logos are remote provider-hosted images; missing logos fall back to initials.

URL variants use the same page:

| URL | Output |
| --- | --- |
| `/scoreboard` | Published layout (full dashboard by default) |
| `/scoreboard?layout=cricket` | Full cricket with published camera preset |
| `/scoreboard?layout=cricket-dual-host` | Force the standard dual-host cricket frames |
| `/scoreboard?layout=full` | Force full layout |
| `/scoreboard?layout=compact` | Top horizontal score strip |
| `/scoreboard?layout=lower-third` | Bottom score strip |
| `/scoreboard?transparent=true` | Transparent outside scoreboard panels |
| `/scoreboard?layout=lower-third&transparent=true` | Transparent lower third |

Explicit URL options override the corresponding published display setting for that browser source. The design canvas fits inside any viewport while maintaining its 16:9 aspect ratio. Full cricket stays at 100% for camera alignment. Other compositions support 50–100% scale.

Stream delay is 0–180 seconds. Publication and automatic scores enter a delayed queue; publishing the same cricket match at the same delay keeps queued balls. Switching matches or changing delay replaces that queue. Visibility and freeze remain immediate. A first publication with delay leaves the output on standby until due. A pending delay queue is intentionally not replayed after a server restart.

## Verified provider coverage

Verified on **December 15, 2026** against actual HTTP responses. Availability is not a promise of live freshness, complete statistics, or a broadcast license. See [provider notes](docs/PROVIDERS.md) and [verification report](docs/provider-verification.json).

| Source / sport | Status | Implemented coverage |
| --- | --- | --- |
| ESPN cricket | Verified, variable coverage | Dynamic header discovery; series scoreboards and match summaries. Current score, innings, balls, target, available active batters/bowler. |
| ESPN football | Verified | Premier League, La Liga, Champions League, FIFA World Cup; available statistics/events. |
| ESPN basketball | Verified | NBA, quarters, clock, available periods/leaders. |
| ESPN NFL / NHL / MLB | Verified core scores | Scores, status, period/inning, clock, available situation. |
| ESPN tennis | Partial, verified responses | ATP/WTA tournament groupings, match pairs, set results. Point/serve/duration availability varies. |
| ESPN Formula 1 | Partial, verified responses | Race/session classification; live timing/gaps are not guaranteed. |
| OpenLigaDB football | Verified | Bundesliga and 2. Bundesliga current matchweek; scores and goals. Community maintained. |
| Nepal/India internationals, IPL, ICC events, Asia Cup, NPL | Discovery-dependent | Only exposed when present in the cricket discovery response. No promised all-season catalog. |
| Any missing competition | Manual supported | All eight sports; no fabricated provider fallback. |

The discovery response contained 14 cricket competitions when tested, including Nepal's Prime Minister Cup Women's National Cricket Tournament, Big Bash League, ICC Cricket World Cup Qualifier Play-off, Under-19 Women's T20 Asia Cup, and Indian Street Premier League. Indian Street Premier League is **not** IPL. The requested major tournaments were not all active or discoverable at verification time.

## Provider terms and attribution

ESPN endpoints are unofficial and have no supported public API contract or service guarantee. An HTTP 200 response is **not permission** to automate, reproduce, or commercially broadcast the data. [Disney/ESPN terms](https://disneytermsofuse.com/english/) restrict automated extraction and commercial use without authorization. No license is supplied by this project. Obtain appropriate authorization before using ESPN-sourced data on a public or monetized livestream. The on-screen ESPN credit is informational and does not confer rights. Use appropriately sourced manual scores if authorization is unavailable.

OpenLigaDB's [data license](https://openleaguedb.net/en/license) permits use under ODbL 1.0 with attribution and applicable redistribution obligations. Its credit is retained on the output even if OffScript branding is hidden: **Data from OpenLigaDB (www.openligadb.de), licensed under ODbL 1.0**. Its [API terms](https://www.openligadb.de/en/terms-of-use) request conservative shared requests, caching, change checks, jitter, and backoff. The adapter uses the verified season/matchday change-check endpoint and at most one request per minute per league during active use, alternating a detected change with a subsequent data fetch; outside active windows it caches for up to six hours. This can add latency.

Team logos and trademarks are not covered by the OpenLigaDB data license. Logos default to off; OpenLigaDB external image URLs are never embedded. Enabling ESPN team logos requires the operator to assess image rights. No athlete headshots are used.

## Reliability and security

- Only the backend requests sports data. Approved upstream hosts are hardcoded; redirects and arbitrary upstream URLs are rejected.
- Requests have a 10-second timeout, shared in-flight deduplication, bounded cache, provider health, 429 Retry-After handling, and exponential cooldown up to five minutes. Retries occur on subsequent scheduled attempts rather than immediate request loops.
- Live ESPN polling starts at 30 seconds; 15–300 seconds is configurable. Upcoming matches poll no faster than five minutes. Completed matches stop scheduled polling. Opening more scoreboard windows does not add provider requests.
- Failed fetches preserve the last good output and show “Updates delayed.” Automatic requests cannot overwrite manual groups. Late responses after republishing, resetting, or freezing are ignored.
- JSON request bodies, provider envelopes, normalized matches, settings, and persisted state are validated with Zod. React escapes displayed text. Rich upstream HTML is stripped and never rendered.
- Default binding is `127.0.0.1`. Private API calls require a process-scoped CSRF token obtained through the authenticated control session endpoint. Cross-origin control requests are rejected. Public sockets only receive published state and accept no write events. The private control namespace requires the token.
- For LAN access, copy `.env.example` to `.env`, set `HOST=0.0.0.0`, and set a **16+ character CONTROL_PASSWORD**. Startup refuses a non-loopback host without it. `/control` and private APIs prompt for HTTP Basic authentication (any username). Scoreboard access remains public/read-only. Basic authentication on plain HTTP is suitable only for a trusted local network; do not port-forward the app to the internet. HTTPS termination would be needed for an untrusted network.
- State is atomically written to `data/state.json`. A restored live match is marked as awaiting verification. Automatic matches are rechecked. Manual matches require review and republishing; running clocks are paused on restart. Preview history is not restored.

`PORT`, `HOST`, `CONTROL_PASSWORD`, and `DATA_FILE` are optional environment settings. `.env` loads automatically. Use an absolute `DATA_FILE` to store state elsewhere. The app persists the draft match, selected sport, mode, display preferences, theme colors, delay, refresh interval, locks, and last published match.

## Tests and verification

```sh
npm test                 # deterministic scoring, provider, state, API/socket tests
npm run build           # TypeScript and production frontend/server build
npm run test:e2e         # run while the app is on port 3000
npm run verify:providers # optional real provider verification; makes network requests
```

Browser tests use Microsoft Edge by default on this Windows workspace. For cross-platform Chromium:

```sh
npx playwright install chromium
```

Set `PLAYWRIGHT_CHANNEL=chromium` before `npm run test:e2e` (`$env:PLAYWRIGHT_CHANNEL='chromium'` in PowerShell). Tests operate on the running application and deliberately change its preview/program; set `OFFSCRIPT_TEST_URL` to the test server origin and use a separate `DATA_FILE` if you need to preserve an existing show. Screenshots and failure traces are written to `test-results/`.

Coverage includes legal-ball arithmetic, extras/wickets/innings bounds, football scoring, basketball clocks, external normalization, request deduplication and 429 handling, selection/publication separation, undo, override preservation, stale-response rejection, delayed queues, freeze/resume, failure recovery, persistence, socket reload/reconnect, write protection, all eight sport layouts, long team names, unavailable statistics, broken logos, transparency, fullscreen, and viewport overflow at 1920×1080, 1280×720, 1366×768.

## Project map and extension points

```text
client/src/pages/                  ControlDashboard and Scoreboard
client/src/components/control/     match selection, settings, manual editor, score desk
client/src/components/scoreboard/  shared canvas and sport renderers
client/src/hooks/                  revision-aware Socket.IO state
client/src/services/               normalized API client
server/src/providers/              ESPN/OpenLigaDB adapters and bounded HTTP cache
server/src/services/broadcast.ts   authoritative preview/program state machine
server/src/storage/                atomic JSON store
server/src/app.ts                  REST routes, security and socket channels
shared/schema.ts                   Zod models and discriminated sport data
shared/scoring.ts                  pure scoring operations and clock/over helpers
tests/                            deterministic and browser tests
docs/                             provider audit and saved response fixtures
```

To add a provider, implement `SportsProvider` in `server/src/providers/types.ts`, validate the raw response, return `Match` objects validated by `matchSchema`, register the adapter, and explicitly add its reviewed host to the HTTP allowlist. Add fixture normalization and failure tests. Never put upstream requests in a React component.

To add a sport, extend `sportSchema`, the discriminated sport-data schema, `createMatch` / `applyAction`, the manual editor, and the shared renderer. All layouts reuse the same canvas, so add browser containment tests for each variation.

## API

All API responses use `{ ok: true, data }` or `{ ok: false, error }` and meaningful HTTP status codes. Private mutating calls send `X-Offscript-Token` from `GET /api/session` and the current control `revision`. A conflicting revision returns 409. Invalid content returns 400; authentication failures 401; forbidden origins/tokens 403.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Public health |
| GET | `/api/broadcast/state` | Public published state only |
| GET | `/api/session` | Private control state and CSRF token |
| GET | `/api/sports`, `/api/providers/status` | Supported sports/provider health |
| GET | `/api/competitions?sport=cricket&provider=espn` | Competition discovery |
| GET | `/api/matches?sport=cricket&provider=espn&competition=…&date=YYYY-MM-DD` | Optional-date fixtures |
| GET | `/api/matches/:provider/:matchId?sport=…&competition=…` | Normalized details |
| POST | `/api/broadcast/select`, `/create` | Select or create a preview |
| POST | `/api/broadcast/publish` | Publish preview with configured delay |
| PATCH | `/api/broadcast/settings` | Update preview settings |
| POST | `/api/broadcast/manual-update`, `/undo`, `/clear-overrides` | Preview operations |
| POST | `/api/broadcast/freeze`, `/resume`, `/visibility`, `/reset`, `/refresh` | Broadcast controls |

## Troubleshooting and limits

- **Port busy:** stop the previous OffScript process, or change `PORT` and update the OBS URL. Do not run dev and production simultaneously on port 3000.
- **No matches:** clear the date for latest-feed results, try another competition, or use Manual. Missing coverage is not replaced with sample data.
- **Delayed feed:** last valid scores remain. Check provider health, wait for backoff, or change to Manual/Overrides. Force refresh still honors the cache.
- **Scores did not go live:** check Preview vs Program, publish your manual edits, and check delay, visibility, freeze, and override locks.
- **Old restored match:** review and republish manual scores; automatic matches will be checked before being presented as live again.
- **Transparent output looks dark:** use `?transparent=true`; enable OBS's normal transparent browser background. Panels themselves remain opaque for legibility.
- **Bad configuration file:** stop the server, back up `data/state.json`, then rename it and restart for a clean state. Invalid persisted data fails validation instead of silently overwriting your settings.
- **Fullscreen unavailable:** foreground the control tab and use a normal browser window. The app reports a failure if browser policy disallows fullscreen.
- **Scope of verification:** browser reload/reconnect and state transitions are automated. A multi-hour real YouTube/OBS broadcast and real live scoring accuracy have not been certified. Keyless upstream delays, rate limits, missing fields, and licensing remain operator considerations.
