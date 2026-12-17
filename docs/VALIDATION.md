# Validation results

Validated on 17 December 2026 on Windows with Node 26.13.0 and Microsoft Edge. The production build ran on loopback port 3100 with a separate test state file.

- TypeScript and production build: passed.
- Vitest passed **42 tests across six files**.
- Playwright passed **9 tests against the production build**.
- [Recorded T20, Test and ODI summaries](CRICKET.md) rendered at 1080p and 720p. Full camera rectangles matched design coordinates at 1080p and scaled within half a pixel at 720p.
- The browser suite checked the four camera presets, guide removal, a single boundary animation across repeated publication, disabled animations, byes, undo, innings reversal and host names.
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
- Actual screenshots were inspected; generated screenshots are in `test-results/` after running the browser tests.

Provider reachability and sample responses are recorded separately in `PROVIDERS.md` and `provider-verification.json`. Live-score timeliness, real OBS capture, and a multi-hour livestream have not been independently certified. Fixtures are not used as runtime data.

The test process stopped after validation. Test publications used a disposable state file so the operator's existing program remained separate.
