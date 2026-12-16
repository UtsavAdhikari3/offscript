import { test, expect, type APIRequestContext } from '@playwright/test';
import { createMatch } from '../../shared/scoring';
import { sports, type Sport } from '../../shared/schema';
async function command(
  request: APIRequestContext,
  path: string,
  body: Record<string, unknown> = {},
  method = 'POST',
) {
  const session = await request.get('/api/session').then((r) => r.json());
  const response = await request.fetch('/api/broadcast/' + path, {
    method,
    headers: { 'X-Offscript-Token': session.data.token },
    data: { ...body, revision: session.data.control.revision },
  });
  expect(response.ok()).toBeTruthy();
  return response.json();
}
test('all eight sports render long names and missing data without clipping the output', async ({
  page,
  request,
}) => {
  for (const sport of Object.keys(sports) as Sport[]) {
    const m = createMatch(sport);
    m.teams[0].name =
      'A very long international representative team name from the Himalayan region';
    m.teams[1].name =
      'Another extraordinarily long visiting international representative team name';
    m.competition = 'International championship • long-name layout verification';
    m.teams[0].logo = 'https://a.espncdn.com/missing-logo.png';
    m.events = ['42′ Goal scored by the home captain', '74′ A substitution for the visiting side'];
    if (m.data.kind === 'f1')
      m.data.standings = Array.from({ length: 20 }, (_, i) => ({
        position: i + 1,
        name: `Driver ${i + 1}`,
        value: i === 0 ? 'Leader' : `+${i}.200`,
      }));
    await command(request, 'select', { match: m });
    await command(
      request,
      'settings',
      { settings: { logos: true, layout: 'full', transparent: false } },
      'PATCH',
    );
    await command(request, 'publish');
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.route('https://a.espncdn.com/**', (r) => r.abort());
    await page.goto('/scoreboard');
    await expect(page.locator('.score-design')).toBeVisible();
    await expect(page.locator('.score-footer')).toContainText('OPERATOR SCORED');
    const footer = await page.locator('.score-footer').boundingBox();
    expect(footer!.y + footer!.height).toBeLessThanOrEqual(720);
    const status = await page.locator('.score-status').boundingBox();
    const detail = await page.locator('.score-detail').boundingBox();
    expect(status!.y).toBeGreaterThanOrEqual(detail!.y + detail!.height - 1);
    const clipped = await page
      .locator('.score-design')
      .evaluate((el) =>
        Array.from(el.querySelectorAll('h2')).some((h) => h.scrollHeight > h.clientHeight + 1),
      );
    expect(clipped, `${sport} team name was clipped`).toBe(false);
    await page.screenshot({ path: `test-results/sport-${sport}.png` });
  }
});
test('display settings remain private, transparent output is transparent, and controls work', async ({
  page,
  request,
  context,
}) => {
  await command(request, 'create', { sport: 'cricket', demo: true });
  await command(
    request,
    'settings',
    { settings: { logos: false, layout: 'full', transparent: false, delay: 0, scale: 1 } },
    'PATCH',
  );
  await command(request, 'publish');
  await page.goto('/control');
  await expect(page.getByText('System online')).toBeVisible();
  await page.getByRole('switch', { name: 'Transparent background' }).click();
  let state = await request.get('/api/broadcast/state').then((r) => r.json());
  expect(state.data.settings.transparent).toBe(false);
  await page.getByRole('button', { name: 'Compact', exact: true }).click();
  await page.getByRole('switch', { name: 'Match statistics' }).click();
  await page.getByRole('button', { name: 'Publish to Stream' }).click();
  await expect
    .poll(async () =>
      request
        .get('/api/broadcast/state')
        .then((r) => r.json())
        .then((x) => x.data.settings.layout),
    )
    .toBe('compact');
  const out = await context.newPage();
  await out.goto('/scoreboard');
  await expect(out.locator('html')).toHaveClass('obs-transparent');
  expect(await out.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe(
    'rgba(0, 0, 0, 0)',
  );
  await expect(out.locator('.status-pill')).toContainText('DEMO');
  await page.getByRole('button', { name: 'Freeze', exact: true }).click();
  await expect(out.locator('.score-status')).toContainText('UPDATES PAUSED');
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(out.locator('.score-status')).not.toContainText('UPDATES PAUSED');
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'OBS setup guide', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Close help' }).click();
  await page.bringToFront();
  await page.getByRole('button', { name: 'Toggle fullscreen' }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.getByRole('button', { name: 'Toggle fullscreen' }).click();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(out.locator('.standby')).toBeVisible();
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await expect(page.getByRole('button', { name: 'Publish to Stream' })).toBeDisabled();
  await command(
    request,
    'settings',
    { settings: { layout: 'full', transparent: false, statistics: true } },
    'PATCH',
  );
});
