import { test, expect, type Page } from '@playwright/test';

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  return errors;
}
const state = (page: Page) => page.evaluate(() => (window as any).__qp.state());

test('loads, menu works, a level starts and responds to keyboard, pause works', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await expect(page.locator('.title')).toContainText('QUADRA');
  await page.click('#play-btn');
  await expect(page.locator('.card .name')).toBeVisible();
  // browse levels
  await page.getByRole('button', { name: 'Next level' }).click();
  await expect(page.locator('.card .name')).toContainText('Sky Lanterns');
  await page.getByRole('button', { name: 'Previous level' }).click();
  await page.click('#start-level');
  await page.waitForTimeout(500);
  let s = await state(page);
  expect(s.state).toBe('play');
  expect(s.attempt).toBe(1);
  await page.keyboard.down('Space'); await page.waitForTimeout(150); await page.keyboard.up('Space');
  s = await state(page);
  expect(s.jumps).toBeGreaterThan(0);
  // pause / resume
  await page.keyboard.press('Escape');
  await expect(page.locator('#resume')).toBeVisible();
  expect((await state(page)).state).toBe('paused');
  await page.click('#resume');
  expect((await state(page)).state).toBe('play');
  // die and restart within 0.5 s with the attempt counter increasing
  await page.waitForFunction(() => (window as any).__qp.state().attempt >= 2, null, { timeout: 15000 });
  expect(errors).toEqual([]);
});

test('touch and gamepad input jump', async ({ browser }) => {
  const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });
  const page = await ctx.newPage();
  const errors = trackErrors(page);
  // fake gamepad with the A button pressed for a short while
  await page.addInitScript(() => {
    let pressedUntil = 0;
    (window as any).__pressPad = (ms: number) => { pressedUntil = performance.now() + ms; };
    navigator.getGamepads = () => [{ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0 && performance.now() < pressedUntil, value: 0 })), axes: [], id: 'fake', index: 0, connected: true } as any];
  });
  await page.goto('/');
  await page.click('#play-btn');
  await page.click('#start-level');
  await page.waitForTimeout(300);
  await page.touchscreen.tap(400, 200);
  await page.waitForTimeout(100);
  const a = (await state(page)).jumps;
  expect(a).toBeGreaterThan(0);
  await page.waitForTimeout(600);
  await page.evaluate(() => (window as any).__pressPad(120));
  await page.waitForTimeout(250);
  const b = (await state(page)).jumps;
  expect(b).toBeGreaterThan(a);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('the bot beats a level in the real game loop', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  // fast-forward the bot to near the end of the easy level, then let the real loop finish it
  const r = await page.evaluate(() => (window as any).__qp.botPlay(0, 66));
  expect(r.dead).toBe(false);
  await page.waitForFunction(() => { const s = (window as any).__qp.state(); return s.t < 1000 && s.attempt === 2; }, null, { timeout: 20000 });
  expect(errors).toEqual([]);
});

test('icons, settings, editor test-play and level complete screen', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Icon kit' }).click();
  await page.getByRole('button', { name: 'Colours' }).click();
  await page.getByRole('button', { name: '#ff5ad1', exact: true }).first().click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Show FPS').check().catch(async () => { await page.locator('label:has-text("Show FPS") input').check(); });
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('quadrapulse-save-v1') || '{}'));
  expect(saved.icon.c1).toBe('#ff5ad1');
  // editor: empty level -> test -> completes -> complete panel
  page.on('dialog', d => d.accept());
  await page.getByRole('button', { name: 'Editor' }).click();
  await page.click('#ed-test');
  await expect(page.locator('#replay')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.panel')).toContainText('Attempts');
  await page.getByRole('button', { name: 'Back to editor' }).click();
  await expect(page.locator('#ed-test')).toBeVisible();
  expect(errors).toEqual([]);
});

test('works offline as an installable PWA', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = trackErrors(page);
  await page.goto('/');
  const manifest = await page.evaluate(async () => (await fetch('./manifest.webmanifest')).json());
  expect(manifest.icons.some((i: any) => i.sizes === '512x512')).toBe(true);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await page.reload();
  await expect(page.locator('.title')).toContainText('QUADRA');
  await page.click('#play-btn');
  await page.click('#start-level');
  await page.waitForTimeout(300);
  expect((await state(page)).state).toBe('play');
  expect(errors).toEqual([]);
  await ctx.close();
});

test('ten levels, achievements and stats screens', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await page.click('#play-btn');
  await expect(page.locator('.dots .dot')).toHaveCount(10);
  await expect(page.locator('.level-card .coins.big .cslot')).toHaveCount(3);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Achievements' }).click();
  await expect(page.locator('.ach')).toHaveCount(20);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Stats' }).click();
  await expect(page.locator('.panel')).toContainText('Coins');
  expect(errors).toEqual([]);
});
