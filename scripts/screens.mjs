// Real-browser pass: key flows at phone and desktop widths, screenshots to docs/screens/.
// Usage: node scripts/screens.mjs [baseUrl] [prefix]
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:3000';
const prefix = process.argv[3] ?? 'p1';
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
for (const [name, vp] of [['390', { width: 390, height: 844 }], ['1440', { width: 1440, height: 900 }]]) {
  const ctx = await browser.newContext({ viewport: vp, locale: 'en-GB', deviceScaleFactor: 1, timezoneId: 'Europe/Helsinki' });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(`${name} ${page.url()} ${m.text().slice(0, 200)}`); });
  page.on('pageerror', e => errors.push(`${name} pageerror ${e.message.slice(0, 200)}`));
  const shot = async (n) => { await page.waitForTimeout(1500); await page.screenshot({ path: `docs/screens/${prefix}-${n}-${name}.png` }); };

  await page.goto(base + '/'); await shot('home');
  await page.getByRole('button', { name: /Tikkurila → Helsinki Central/ }).click();
  await page.locator('.route').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(2500); await shot('results');
  await page.locator('.route').first().click();
  await page.getByRole('button', { name: /Start live trip/ }).waitFor();
  await page.waitForTimeout(2000); await shot('journey');
  await page.goto(base + '/stops/HSL%3A1000103'); await page.locator('.dep').first().waitFor({ timeout: 20000 }).catch(() => {}); await shot('stop');
  await page.goto(base + '/trips'); await shot('trips');
  await page.goto(base + '/privacy'); await shot('privacy');
  await ctx.close();
}
await browser.close();
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'no console errors');
