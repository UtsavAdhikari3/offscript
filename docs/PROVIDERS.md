# Provider verification — 2026-12-15

The [17 December cricket audit](CRICKET.md#data-verified-on-17-december-2026) adds live T20, Test and completed ODI excerpts, structured delivery outcomes and innings scorecards. It supersedes the earlier cricket coverage notes below.

These observations came from real HTTP requests in this workspace. Saved samples are test fixtures only and are never used as runtime fallbacks.

## ESPN

Base: `https://site.api.espn.com/apis/site/v2/sports`

| Scoreboard path | HTTP | Events in initial response |
| --- | --- | --- |
| `/soccer/eng.1/scoreboard` | 200 | 1 |
| `/soccer/esp.1/scoreboard` | 200 | 1 |
| `/soccer/uefa.champions/scoreboard` | 200 | 9 |
| `/soccer/fifa.world/scoreboard` | 200 | 1 |
| `/basketball/nba/scoreboard` | 200 | 11 |
| `/football/nfl/scoreboard` | 200 | 15 |
| `/hockey/nhl/scoreboard` | 200 | 5 |
| `/baseball/mlb/scoreboard` | 200 | 16 |
| `/racing/f1/scoreboard` | 200 | 1 (multiple sessions) |
| `/tennis/atp/scoreboard` | 200 | 1 (tournament with grouped matches) |
| `/tennis/wta/scoreboard` | 200 | 1 (tournament with grouped matches) |

The default feed date can be historical relative to the current day. A successful response does not prove an active live match or instantaneous updates. Tennis events must be flattened from `groupings[].competitions`; F1 must select the race session and use a classification table rather than pretend it is a two-team game.

Cricket discovery at `https://site.web.api.espn.com/apis/personalized/v2/scoreboard/header?sport=cricket` returned 200 and 14 leagues. These are discovered values, not a hardcoded catalog:

- Quaid-e-Azam Trophy Gold 2026/27
- England Under-19s tour of Pakistan 2026/27
- Plunket Shield
- Quaid-e-Azam Trophy Silver League 2026/27
- Women's National Cricket League
- Prime Minister Cup Women's National Cricket Tournament (Nepal)
- ICC Cricket World Cup Qualifier Play-off
- Bhutan Tri-Nation T20I Series
- Under-19 Women's T20 Asia Cup
- Australia Women tour of Sri Lanka 2026/27
- Mali tour of Gambia 2026/27
- Big Bash League
- Indian Street Premier League
- Pakistan Women tour of West Indies 2026/27

The following **discovered** competition IDs were then probed for both scoreboards and summaries, each returning 200:

| Series | Scoreboard | Summary event |
| --- | --- | --- |
| 8044 / Big Bash League | `/cricket/8044/scoreboard` | `/cricket/8044/summary?event=1545499` |
| 19990 / Prime Minister Cup Women | `/cricket/19990/scoreboard` | `/cricket/19990/summary?event=1565363` |
| 1561011 / Quaid-e-Azam Trophy Gold | `/cricket/1561011/scoreboard` | `/cricket/1561011/summary?event=1561042` |

Cricket normalization selects actual batting lines from each competitor's `linescores`, reads the current innings, converts over notation to legal balls, and retains multi-innings score text. Summary roster statistics can supply current batsmen and bowler. The tested completed summary contained older `matchcards` inconsistent with its final header; the adapter deliberately avoids treating those cards as current players. Active roster markers and matching innings are required. Missing striker/bowler/recent-ball information is hidden rather than guessed. Rich commentary and athlete headshots are not displayed.

No attempt was made to evade authorization, rate limits, bot controls, or private ESPN `$ref` hosts embedded in responses. Those references are never followed. Public endpoint accessibility does not settle usage rights. Read the [Disney/ESPN terms](https://disneytermsofuse.com/english/), particularly Restrictions and Commercial Use, before using this adapter publicly. This project provides no ESPN broadcast license.

## OpenLigaDB

Verified 200 responses:

- `https://api.openligadb.de/getmatchdata/bl1` (9 matches)
- `https://api.openligadb.de/getmatchdata/bl2`
- `https://api.openligadb.de/getcurrentgroup/bl1`
- `https://api.openligadb.de/getlastchangedate/bl1/2026/13`

The abbreviated change URLs without both season and matchday returned 404 and are **not used**. Season and matchday now come from actual response metadata. Runtime uses the complete path and a per-league cache. See [official API examples](https://github.com/OpenLigaDB/OpenLigaDB-Samples).

This is community data with variable completeness. Goal events are supported; possession, shots, cards, and live clocks are not fabricated if absent. Match results distinguish the full-time/current total from the half-time result. External logo links are excluded.

Source attribution remains visible independently of OffScript branding. [ODbL license and attribution](https://openleaguedb.net/en/license), [API fair-use terms](https://www.openligadb.de/en/terms-of-use). ODbL covers the data, not team crests or trademarks. The poller honors conservative request spacing and uses cached last-known-good data during outages.
