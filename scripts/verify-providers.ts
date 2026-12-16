import { mkdir, writeFile } from 'node:fs/promises';
const base = 'https://site.api.espn.com/apis/site/v2/sports/';
const paths = [
  'soccer/eng.1',
  'soccer/esp.1',
  'soccer/uefa.champions',
  'soccer/fifa.world',
  'basketball/nba',
  'football/nfl',
  'hockey/nhl',
  'baseball/mlb',
  'racing/f1',
  'tennis/atp',
  'tennis/wta',
];
const urls = [
  ...paths.map((p) => base + p + '/scoreboard'),
  'https://site.web.api.espn.com/apis/personalized/v2/scoreboard/header?sport=cricket',
  'https://api.openligadb.de/getmatchdata/bl1',
];
await mkdir('docs/provider-samples', { recursive: true });
const results = await Promise.all(
  urls.map(async (url, i) => {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
      const body = await r.text();
      await writeFile(`docs/provider-samples/${i}.json`, body);
      const data = JSON.parse(body);
      return {
        url,
        status: r.status,
        events: data.events?.length,
        keys: Object.keys(data),
        sample: i,
      };
    } catch (e) {
      return { url, error: String(e) };
    }
  }),
);
await writeFile(
  'docs/provider-verification.json',
  JSON.stringify({ verifiedAt: new Date().toISOString(), results }, null, 2),
);
console.log(JSON.stringify(results, null, 2));
