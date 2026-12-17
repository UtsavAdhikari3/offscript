import { test, expect, type Page } from '@playwright/test';
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(() => ({
      x: document.documentElement.scrollWidth > innerWidth,
      y: document.documentElement.scrollHeight > innerHeight,
    })),
  ).toEqual({ x: false, y: false });
}
test('manual scoring stays private until publication and reconnect restores program', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/control');
  await expect(page.getByText('System online')).toBeVisible();
  await page.getByRole('button', { name: 'Create manual match' }).click();
  await expect(page.getByRole('button', { name: 'Publish to Stream' })).toBeEnabled();
  await page.getByRole('button', { name: 'Edit details' }).click();
  await page.getByLabel('Home team name', { exact: true }).fill('Nepal');
  await page.getByLabel('Away team name', { exact: true }).fill('India');
  await page.getByLabel('Competition name', { exact: true }).fill('Manual test match');
  await page.getByLabel('Batter 1 name', { exact: true }).fill('Opening batter');
  await page.getByRole('button', { name: 'Save to preview' }).click();
  const scoreboard = await context.newPage();
  await scoreboard.goto('/scoreboard');
  await page.getByRole('button', { name: 'Publish to Stream' }).click();
  await expect(scoreboard.getByRole('heading', { name: 'Nepal', exact: true })).toBeVisible();
  await expect(scoreboard.locator('.team-score-block').first()).toContainText('Yet to bat');
  await page.getByRole('button', { name: '4 Four', exact: true }).click();
  await expect(page.locator('.preview-frame .team-score-block').first()).toContainText('4/0');
  await expect(scoreboard.locator('.team-score-block').first()).toContainText('Yet to bat');
  await page.getByRole('button', { name: 'Publish to Stream' }).click();
  await expect(scoreboard.locator('.team-score-block').first()).toContainText('4/0');
  await page.getByRole('button', { name: 'Hide', exact: true }).click();
  await expect(scoreboard.getByRole('heading', { name: 'Nepal', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show', exact: true }).click();
  await expect(scoreboard.getByRole('heading', { name: 'Nepal', exact: true })).toBeVisible();
  await scoreboard.reload();
  await expect(scoreboard.locator('.team-score-block').first()).toContainText('4/0');
  expect(await scoreboard.locator('button,input,select,nav').count()).toBe(0);
  expect(errors).toEqual([]);
});
for (const size of [
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
]) {
  test(`no document overflow and contained canvas at ${size.width}×${size.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto('/control');
    await expect(page.getByRole('heading', { name: "You're in control." })).toBeVisible();
    await noOverflow(page);
    await page.screenshot({ path: `test-results/control-${size.width}.png`, fullPage: true });
    for (const suffix of ['', '?layout=compact', '?layout=lower-third&transparent=true']) {
      await page.goto('/scoreboard' + suffix);
      await expect(page.locator('.score-design')).toBeVisible();
      await noOverflow(page);
      const box = await page.locator('.broadcast-canvas').boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(-1);
      expect(box!.y).toBeGreaterThanOrEqual(-1);
      expect(box!.x + box!.width).toBeLessThanOrEqual(size.width + 1);
      expect(box!.y + box!.height).toBeLessThanOrEqual(size.height + 1);
      await page.screenshot({
        path: `test-results/scoreboard-${size.width}-${suffix.includes('compact') ? 'compact' : suffix.includes('lower') ? 'lower' : 'full'}.png`,
      });
    }
  });
}
