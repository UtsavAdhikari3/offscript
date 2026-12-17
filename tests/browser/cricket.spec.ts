import { test, expect, type APIRequestContext } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { EspnProvider } from '../../server/src/providers/espn';
import { ProviderHttp } from '../../server/src/providers/http';
import { createMatch } from '../../shared/scoring';
import { defaultSettings } from '../../shared/schema';

async function send(request: APIRequestContext, path: string, data: object = {}) {
  const { data: session } = await (await request.get('/api/session')).json();
  const r = await request.fetch('/api/broadcast/' + path, {
    method: path === 'settings' ? 'PATCH' : 'POST',
    data: { revision: session.control.revision, ...data },
    headers: { 'X-Offscript-Token': session.token },
  });
  expect(r.ok(), await r.text()).toBeTruthy();
}
async function recorded(key: string) {
  const raw = readFileSync('docs/provider-samples/cricket-' + key + '-excerpt.json', 'utf8');
  const p = new EspnProvider(new ProviderHttp(async () => new Response(raw)));
  return p.getMatchDetails({
    ...createMatch('cricket'),
    id: JSON.parse(raw).header.id,
    competition: (
      {
        t20: 'Big Bash League',
        test: 'New Zealand tour of Australia',
        odi: 'ICC Cricket World Cup Qualifier Play-off',
      } as Record<string, string>
    )[key],
  });
}
test('recorded cricket broadcasts fit the OBS grid', async ({ page, request }) => {
  for (const key of ['t20', 'test', 'odi']) {
    const match = await recorded(key);
    await send(request, 'select', { match });
    await send(request, 'settings', {
      settings: {
        ...defaultSettings,
        autoUpdate: false,
        colors: match.teams.map((t) => t.color),
        hosts: ['Alex Morgan', 'Sam Taylor'],
      },
    });
    await send(request, 'publish');
    await page.goto('/scoreboard?layout=cricket');
    await expect(page.locator('.cricket-board')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1920, 1280]) {
      const height = (width * 9) / 16;
      await page.setViewportSize({ width, height });
      const slots = page.locator('.camera-content');
      await expect(slots).toHaveCount(2);
      await expect
        .poll(async () => Math.round((await slots.first().boundingBox())!.width))
        .toBe(Math.round((width * 560) / 1920));
      for (const [i, x] of [64, 1296].entries()) {
        const box = (await slots.nth(i).boundingBox())!;
        for (const [k, v] of Object.entries({ x, y: 275, width: 560, height: 315 }))
          expect(Math.abs(box[k as keyof typeof box] - (v * width) / 1920)).toBeLessThan(0.5);
      }
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth === innerWidth &&
            document.documentElement.scrollHeight === innerHeight,
        ),
      ).toBe(true);
      const issues = await page.locator('.cricket-board').evaluate((root) => {
        const errors: string[] = [];
        for (const el of root.querySelectorAll(
          '.c-profile h3,.c-head,.c-score,.c-player,.c-metrics,.c-team,.score-status,.c-strip,.c-slot,.fit-line',
        )) {
          const box = el.getBoundingClientRect();
          for (const child of el.children) {
            const b = child.getBoundingClientRect();
            if (
              b.x < box.x - 1 ||
              b.y < box.y - 2 ||
              b.right > box.right + 1 ||
              b.bottom > box.bottom + 2
            ) {
              if (!child.matches('.c-nameplate,.c-result,.c-splash'))
                errors.push(el.className + ' ' + child.className + ' ' + child.textContent);
            }
          }
        }
        return errors;
      });
      expect(issues).toEqual([]);
      await page.screenshot({ path: 'test-results/cricket-' + key + '-' + width + '.png' });
    }
  }
  await send(request, 'settings', { settings: defaultSettings });
});

test('camera presets, overlays and animation controls stay independent of scoring', async ({
  page,
  request,
}) => {
  const match = createMatch('cricket');
  if (match.data.kind !== 'cricket') throw Error();
  match.data.batters[0].name = 'An extraordinarily long international cricket player name';
  await send(request, 'select', { match });
  await send(request, 'settings', {
    settings: { ...defaultSettings, mode: 'manual', guides: true },
  });
  await send(request, 'publish');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/scoreboard');
  await expect(page.locator('.camera-content').first()).toContainText('X 64');
  await expect(page.locator('.c-profile h3').first()).toContainText('international');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'test-results/cricket-guides.png' });
  for (const [cameras, boxes] of Object.entries({
    large: [
      [256, 248, 640, 360],
      [1024, 248, 640, 360],
    ],
    single: [[640, 248, 640, 360]],
    none: [],
    dual: [
      [64, 275, 560, 315],
      [1296, 275, 560, 315],
    ],
  })) {
    await send(request, 'settings', { settings: { cameras } });
    await send(request, 'publish');
    await expect(page.locator('.camera-content')).toHaveCount(boxes.length);
    for (const [i, [x, y, width, height]] of boxes.entries()) {
      const slot = page.locator('.camera-content').nth(i);
      await expect(slot).toContainText('Host ' + (i + 1));
      expect(await slot.boundingBox()).toEqual({ x, y, width, height });
    }
  }
  await send(request, 'settings', { settings: { guides: false } });
  await send(request, 'manual-update', { action: { type: 'ball', outcome: '4' } });
  await send(request, 'publish');
  const splash = page.locator('.c-splash');
  await expect(splash).toHaveText('Four');
  await expect(page.locator('.guides')).toHaveCount(0);
  await expect(splash).toHaveCount(0);
  await send(request, 'publish');
  await send(request, 'freeze');
  await expect(page.locator('.c-update')).toHaveText('UPDATES PAUSED');
  await expect(splash).toHaveCount(0);
  await send(request, 'settings', { settings: { animations: false, cameras: 'none' } });
  await send(request, 'manual-update', { action: { type: 'ball', outcome: '6' } });
  await send(request, 'publish');
  await expect(page.locator('.c-result strong')).toHaveText('6');
  await expect(splash).toHaveCount(0);
  await page.goto('/scoreboard?layout=cricket-dual-host');
  await expect(page.locator('.camera-content')).toHaveCount(2);
  await send(request, 'settings', { settings: defaultSettings });
});
test('operator records extras, undoes, changes innings, edits camera names and publishes', async ({
  page,
  request,
}) => {
  await send(request, 'create', { sport: 'cricket' });
  await page.goto('/control');
  await expect(page.getByText('System online')).toBeVisible();
  await page.getByRole('button', { name: 'B Byes', exact: true }).click();
  await page.getByLabel('Runs completed').fill('2');
  await page.getByRole('button', { name: 'Record ball' }).click();
  const score = page.locator('.team-score-block').first();
  await expect(score).toHaveText('2/0');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(score).toHaveText('Yet to bat');
  await page.getByRole('button', { name: '4 Four' }).click();
  await page.getByRole('button', { name: 'Innings' }).click();
  await page.getByLabel('Target (blank if none)').fill('5');
  await page.getByRole('button', { name: 'Start innings' }).click();
  await expect(page.locator('.on-strike h2')).toContainText('Away team');
  await expect(page.locator('.fielding .team-score-block')).toHaveText('4/0');
  await page.getByLabel('Host 1 display name').fill('Home commentary');
  await page.getByLabel('Host 1 display name').press('Enter');
  await expect(page.locator('.c-nameplate').first()).toHaveText('Home commentary');
  await page.getByLabel('Host layout').selectOption('single');
  await expect(page.locator('.camera-content')).toHaveCount(1);
  await page.getByRole('button', { name: 'Publish to Stream' }).click();
  await expect(page.getByText('Published to stream.')).toBeVisible();
  await send(request, 'settings', { settings: defaultSettings });
});
