# OffScript cricket studio

## Operating the show

1. Open `/control`, choose Cricket and select a competition and match. Selecting an ESPN match loads a summary for preview. Refresh retries when the provider cache permits. A new manual match and a labeled demo also work offline.
2. Use **Full** for camera presets. Set host names, select a background and choose Midnight or Carbon. The player image switch shows original silhouettes and initials. The overlay has no camera, microphone or conferencing code.
3. Set the stream delay before publishing. **Publish to Stream** sends the draft, including settings. Subsequent manual scores need publication. The Program tab shows the audience output. Freeze holds that output and clears pending updates. Resume uses the active score and configured delay.
4. For automatic matches, use **Overrides** before editing. Changed groups appear under the score desk. A change to one cricket statistic locks the whole cricket data group. Release overrides, refresh preview and publish to return those groups to the feed. A disconnected or failed update leaves the previous score visible with an updates-delayed indicator.
5. Use **Edit details** to set a phase such as Rain delay, Innings break, Lunch, Tea or Stumps. Put the result in Status / match result and choose Completed for a win, draw, abandonment or no result. Enter a revised target and revised legal-ball limit from the official scorer. OffScript does not calculate DLS par scores.

## OBS Edit Transform

Use a 1920 × 1080 scene with a 1920 × 1080 Browser Source at (0, 0). Use `http://127.0.0.1:3000/scoreboard` for the operator's published layout. `?layout=cricket` forces Full while following camera choices. `?layout=cricket-dual-host` forces the standard two frames. Compact and lower-third have no camera slots.

Place each independent VDO.Ninja Browser Source **above** the scoreboard. Use a 16:9 source, position alignment **Top Left**, 0° rotation, no crop and no bounding box. Set the following position and size in Edit Transform. All values refer to camera content inside the colored borders.

| Preset | Source | X | Y | Width | Height |
| --- | --- | ---: | ---: | ---: | ---: |
| Two hosts + stadium | Host 1 | 64 | 275 | 560 | 315 |
| Two hosts + stadium | Host 2 | 1296 | 275 | 560 | 315 |
| Two larger hosts | Host 1 | 256 | 248 | 640 | 360 |
| Two larger hosts | Host 2 | 1024 | 248 | 640 | 360 |
| One host | Host 1 | 640 | 248 | 640 | 360 |
| Scoreboard only | Hide both sources | — | — | — | — |

Enable **Camera alignment guides** and publish. Align camera edges with the dashed outlines. Disable guides and publish again. A camera preset changes the artwork only. Switch or reposition the OBS sources to match. Use one OBS scene per preset for quick changes. For 720p output, scale the composed 1080p scene to 1280 × 720. If the base canvas itself is 720p, multiply every position and dimension by 2/3. A non-16:9 browser viewport centers the composition with unused margins.

## Scoring conventions

- Enter overs as integer legal deliveries in the editor. For example, 29.5 overs is 179 balls. Choose T10, T20, ODI or Test before entering a custom limit.
- Score a wide or no-ball with the additional runs **beyond** the one-run penalty. For no-balls choose bat, byes or leg byes. Wides and no-balls leave the legal count unchanged. No-balls count toward batter balls faced. Byes and leg byes do not increase the bowler's conceded runs. See [New Zealand Cricket's scoring formulae](https://www.nzc.nz/media/12873/scorer-companion-final-2016.pdf#page=23).
- Use Wicket for a legal-ball dismissal. Confirm the dismissed batter, completed runs, run source and bowler credit. Enter an incoming name when known. Use Edit details to reconcile unusual cases such as a wicket on an illegal delivery, crossing on a run-out, short runs, overthrows, penalty runs or a mid-over change of bowler. Verify ends and figures before publishing.
- Enter separate bowler totals to track balls, runs, wickets and maidens. A text-only figure cannot be incremented safely and clears on scoring. At over end change or clear the tracked bowler. Record returning bowlers' cumulative figures. An incomplete over without known conceded runs cannot establish a maiden.
- The Innings action archives the team total, then clears players and delivery history. Confirm the next batting side, target, declaration, follow-on or super over. Check the live score before publication. For a super over the preset uses six legal balls and two wickets. Enter a chase target explicitly.
- Recent balls accept comma-separated outcomes such as `0,1,Wd,Nb+4,B2,Lb1,1+W`. The last 24 tokens are retained. Each visible over shows up to 12 deliveries with an ellipsis for earlier extras. A partial window can lack the start of the previous over.
- Milestones are transitions observed while the board is running. A polling interval can skip intermediate events. Reopening the page does not replay existing highlights.

## Data verified on 17 December 2026

The [provider audit](PROVIDERS.md) describes discovery and access limits. The following public summaries were inspected and reduced to test-only excerpts in `docs/provider-samples`. They are never used as runtime fallback data.

| Recorded response | State | Evidence |
| --- | --- | --- |
| [8044 / 1545501](https://site.api.espn.com/apis/site/v2/sports/cricket/8044/summary?event=1545501) | T20, drinks | Two batters, bowler, 31-run stand, extras, target, wide and 18 recent deliveries |
| [24270 / 1528712](https://site.api.espn.com/apis/site/v2/sports/cricket/24270/summary?event=1528712) | Test, stumps | First innings, day and session, one side yet to bat |
| [21320 / 1561118](https://site.api.espn.com/apis/site/v2/sports/cricket/21320/summary?event=1561118) | ODI, final | Target, completed chase, leg bye, wide, wickets and result |

The scoreboard supplies competition and team identifiers, format, match description, status, venue when present, batting lines and score strings. A target may appear only in the score string. Summary headers add legal balls, limits, rates, target, extras, lead, partnerships and fall of wickets. Roster statistics are matched by team and period for innings scorecards. Only explicit active markers populate current player panels. An XI requires exactly eleven starters. Some teams list twelve. Summary notes supply toss information. Recent deliveries use ordered structured commentary fields only when the last ball count and total agree with the innings. Older matchcards and prose commentary are excluded.

Coverage varies by competition. A verified powerplay field, an explicit DLS calculation, a consistent automatic super-over transition and portrait display permission were unavailable in these samples. Use manual controls for missing conditions. No win probability is generated. Licensed team logos remain opt-in. Local flags and team pennants cover absent or failed logos. The illustrated ground is generic. Barlow and Barlow Condensed are bundled locally with their OFL notices.

## Verification

Run `npm test` and `npm run build`. Start a separate production process with `PORT=3100` and a disposable `DATA_FILE`. Set `OFFSCRIPT_TEST_URL=http://127.0.0.1:3100` for `npm run test:e2e`. The browser suite edits and publishes its test state. It writes screenshots under `test-results/` including `cricket-t20-1920.png`, `cricket-test-1280.png`, `cricket-odi-1920.png` and `cricket-guides.png`.
