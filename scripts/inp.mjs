// Measures interaction latency (Event Timing API, the basis of INP) for key interactions,
// with the CPU slowed 4x like Lighthouse's mobile profile. Usage: node scripts/inp.mjs [base]
import { chromium } from '@playwright/test';
const base = process.argv[2] ?? 'http://localhost:3000';
const b = await chromium.launch({ channel: 'chrome' });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB', timezoneId: 'Europe/Helsinki', hasTouch: false });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.addInitScript(() => {
  window.__ev = [];
  new PerformanceObserver(l => l.getEntries().forEach(e => { if (e.interactionId) window.__ev.push([e.name, Math.round(e.duration)]); }))
    .observe({ type: 'event', durationThreshold: 16, buffered: true });
});
const results = [];
const measure = async (label, act) => {
  await page.evaluate(() => { window.__ev = []; });
  await act();
  await page.waitForTimeout(800);
  const ev = await page.evaluate(() => window.__ev);
  const worst = ev.reduce((m, e) => Math.max(m, e[1]), 0);
  results.push([label, worst]);
};
await page.goto(base + '/'); await page.waitForLoadState('networkidle');
await measure('open options', () => page.getByText('Options', { exact: true }).click());
await measure('toggle wheelchair', () => page.getByLabel('Wheelchair accessible').click());
await measure('switch to Depart at', () => page.getByRole('button', { name: 'Depart at' }).click());
await measure('type in From', () => page.getByRole('combobox', { name: 'From' }).pressSequentially('Kamp', { delay: 60 }));
await page.waitForTimeout(1500);
await measure('arrow + enter pick', async () => { await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); });
await page.goto(base + '/'); await page.waitForLoadState('networkidle');
await measure('tap example (navigates, plans)', () => page.getByRole('button', { name: /Tikkurila → Helsinki Central/ }).click());
await page.locator('.route').first().waitFor({ timeout: 30000 });
await page.waitForTimeout(3000);
await measure('open a route', () => page.locator('.route').first().click());
await page.getByRole('button', { name: /Start live trip/ }).waitFor();
await page.waitForTimeout(2000);
await measure('show stops', () => page.getByRole('button', { name: /Show stops/ }).first().click());
await measure('language switch', () => page.selectOption('#lang', 'fi'));
await page.waitForTimeout(1500);
await page.selectOption('#lang', 'en');
// A shared link opened directly: the first touch on the results page starts loading the map.
await page.goto(base + '/?from=60.29217%2C25.04406%2Cstation%2C%2CTikkurila&to=60.17075%2C24.94145%2Cstation%2C%2CHelsinki+Central');
await page.locator('.route').first().waitFor({ timeout: 30000 });
await page.waitForTimeout(2000);
await measure('first tap: Show map (loads MapLibre)', () => page.getByRole('button', { name: 'Show map' }).click());
await measure('next tap while the map starts: Later', () => page.getByRole('button', { name: /Later/ }).click());
await page.waitForTimeout(4000);
await measure('open a route with the map running', () => page.locator('.route').first().click());
await b.close();
for (const [l, ms] of results) console.log(`${String(ms).padStart(4)} ms  ${l}`);
console.log(`worst: ${Math.max(...results.map(r => r[1]))} ms (target < 200 ms)`);
