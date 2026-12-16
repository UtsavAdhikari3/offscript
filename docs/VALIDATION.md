# Validation results

Validated locally on Windows with Node 26.13.0, using the production server at `http://127.0.0.1:3000`.

- TypeScript and production build: passed.
- Vitest: **30 tests passed across five files**.
- Playwright: **6 tests passed against the production server**.
- All eight sports rendered with long team names and missing/broken logos.
- No document overflow at 1920×1080, 1280×720, or 1366×768.
- Full, compact, and lower-third canvas containment checked.
- Scoreboard has no operator buttons, inputs, selects, or navigation.
- Manual preview changes remain unpublished until explicit publication.
- Publication, visibility, freeze/resume, transparency, settings, fullscreen, reset, and clear selection exercised.
- Browser reload and Socket.IO reconnect restore published state.
- HTTP write protection, LAN authentication, and cross-origin rejection tested.
- Failure recovery, delayed queue, stale responses, overrides, undo, persistence, and Windows file-lock retries tested.
- Restored manual clocks do not count time while the server was offline.
- npm audit: **0 reported vulnerabilities** after dependency updates.
- Actual screenshots were inspected; generated screenshots are in `test-results/` after running the browser tests.

Provider reachability and sample responses are recorded separately in `PROVIDERS.md` and `provider-verification.json`. Live-score timeliness, real OBS capture, and a multi-hour livestream have not been independently certified. Fixtures are not used as runtime data.

Final startup state is empty standby: generated test matches were removed from the preview and broadcast. The production process is bound to loopback port 3000.
