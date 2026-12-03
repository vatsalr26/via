import { expect, test } from '@playwright/test';

// Main flows against a production build with real Digitransit data. Times change, so the
// tests check structure (routes, legs, links) rather than exact departures.

test('plan by typing places, open a route, read the journey', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Where to?' })).toBeVisible();
  const from = page.getByRole('combobox', { name: 'From', exact: true });
  await from.fill('Kamppi');
  await expect(page.getByRole('option').filter({ hasText: 'Kamppi' }).first()).toBeVisible();
  await from.press('Enter');
  const to = page.getByRole('combobox', { name: 'To', exact: true });
  await to.fill('Pasila');
  await expect(page.getByRole('option').filter({ hasText: 'Pasila' }).first()).toBeVisible();
  await to.press('Enter');
  await page.getByRole('button', { name: 'Find routes' }).click();

  await expect(page.locator('.route').first()).toBeVisible({ timeout: 30_000 });
  expect(await page.locator('.route').count()).toBeGreaterThan(0);
  await expect(page).toHaveURL(/from=.*to=/); // the search is in the URL, so it can be shared
  await page.locator('.route').first().click();
  await expect(page.getByRole('heading', { name: 'Tickets' })).toBeVisible();
  await expect(page.getByRole('main').getByText(/VIA does not sell tickets/)).toBeVisible();
});

test('an example journey gives routes, and earlier/later work', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Tikkurila → Helsinki Central/ }).click();
  await expect(page.locator('.route').first()).toBeVisible({ timeout: 30_000 });
  const before = await page.locator('.route').count();
  await page.getByRole('button', { name: /Later/ }).click(); // later routes are added below
  await expect.poll(async () => page.locator('.route').count(), { timeout: 30_000 }).toBeGreaterThan(before);
});

test('a shared journey link opens fresh results', async ({ page }) => {
  await page.goto('/?from=60.29217,25.04406,station,,Tikkurila&to=60.17075,24.94145,station,,Helsinki%20Central');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Tikkurila → Helsinki Central');
  await expect(page.locator('.route').first()).toBeVisible({ timeout: 30_000 });
});

test('outside coverage says so instead of failing', async ({ page }) => {
  await page.goto('/?from=60.17075,24.94145,station,,Helsinki&to=59.3293,18.0686,other,,Stockholm');
  await expect(page.getByRole('status').or(page.getByRole('alert')).filter({ hasText: /Finland|cover/i }).first()).toBeVisible({ timeout: 30_000 });
});

test('save a journey and read it offline', async ({ page, context }) => {
  await page.goto('/?from=60.29217,25.04406,station,,Tikkurila&to=60.17075,24.94145,station,,Helsinki%20Central');
  await page.locator('.route').first().click();
  await page.getByRole('button', { name: 'Save trip' }).click();
  await page.goto('/saved');
  await expect(page.locator('a[href^="/saved?trip="]').first()).toBeVisible();
  await context.setOffline(true);
  await page.locator('a[href^="/saved?trip="]').first().click();
  await expect(page.getByText('Saved copy')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Tikkurila');
  await context.setOffline(false);
});

test('saved place can be labelled Home and used to plan', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('via:v1:recent', JSON.stringify([{ lat: 60.16914, lon: 24.93172, kind: 'station', name: 'Kamppi', label: 'Kamppi, Helsinki' }])));
  await page.goto('/saved');
  await page.getByRole('button', { name: 'Save this place' }).click();
  await page.getByRole('combobox', { name: 'Label: Kamppi' }).selectOption('home');
  await expect(page.getByRole('link', { name: /Plan a journey here: Home/ })).toBeVisible();
  await page.getByRole('link', { name: /Plan a journey here: Home/ }).click();
  await expect(page.getByRole('combobox', { name: 'To', exact: true })).toHaveValue(/Kamppi/);
});

test('multi-city: add cities, connections plan themselves, link restores the trip', async ({ page }) => {
  await page.goto('/trips');
  for (const [label, q] of [['Where does the trip start?', 'Helsinki'], ['Add a city', 'Tampere'], ['Add a city', 'Turku']] as const) {
    const f = page.getByRole('combobox', { name: label });
    await f.fill(q);
    await expect(page.getByRole('option').filter({ hasText: q }).first()).toBeVisible();
    await f.press('Enter');
    await expect(page.locator('.trip-item').filter({ hasText: q })).toBeVisible();
  }
  // Each new journey gets the day after the previous one.
  const days = await page.locator('.trip-when input[type=date]').evaluateAll(els => els.map(e => (e as HTMLInputElement).value));
  expect(days).toHaveLength(2);
  expect(days[1]! > days[0]!).toBe(true);
  // Connections are found without pressing anything.
  await expect(page.locator('a.trip-leg')).toHaveCount(2, { timeout: 45_000 });
  // Moving a city keeps the dates in order.
  await page.getByRole('button', { name: 'Move down: Tampere' }).click();
  await expect(page.locator('.trip-item .title')).toHaveText(['Helsinki', 'Turku', 'Tampere']);
  expect(await page.locator('.trip-when input[type=date]').evaluateAll(els => els.map(e => (e as HTMLInputElement).value))).toEqual(days);
  const url = page.url();
  expect(url).toContain('t=');
  await page.goto('/');
  await page.goto(url);
  await expect(page.locator('.trip-item')).toHaveCount(3);
});

test('multi-city: a starter route fills the plan', async ({ page }) => {
  await page.goto('/trips');
  await page.getByRole('button', { name: /Helsinki → Tampere → Turku/ }).click();
  await expect(page.locator('.trip-item')).toHaveCount(3);
  await expect(page.getByText(/2 nights/)).toBeVisible();
});

test('departures page offers nearby and stop search', async ({ page }) => {
  await page.goto('/departures');
  await expect(page.getByRole('heading', { name: 'Departures', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: /near me/i })).toBeVisible();
});

test('language switch to Finnish and Swedish', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel(/Language/).selectOption('fi');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Minne mennään?');
  await page.getByLabel(/Kieli/).selectOption('sv');
  await expect(page.locator('html')).toHaveAttribute('lang', 'sv');
  await page.getByLabel(/Språk/).selectOption('en');
});

test('keyboard: skip link moves focus to the main content', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'keyboard test on desktop');
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: /Skip/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
});

test('unknown page returns 404 with a way back', async ({ page }) => {
  const r = await page.goto('/no-such-page');
  expect(r?.status()).toBe(404);
  await expect(page.getByRole('main').getByRole('link').first()).toBeVisible();
});
