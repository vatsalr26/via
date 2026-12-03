import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// axe (WCAG 2.0/2.1/2.2 A and AA rules) on every page, in light and dark mode.
// Pages with a journey use real Digitransit results.

const JOURNEY = '/?from=60.29205,25.04422,station,,Tikkurila&to=60.17184,24.94129,station,,Helsinki%20Central%20Station';

async function audit(page: Page) {
  // Check the settled page: entrance animations fade content in, and mid-fade colours are not what people read.
  await page.waitForFunction(() => document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity).every(a => a.playState === 'finished'));
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .exclude('.maplibregl-canvas') // the map canvas is decorative; the panel carries the same content
    .analyze();
  const summary = r.violations.map(v => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
  expect(summary, summary.join('\n')).toEqual([]);
}

const pages: [string, string][] = [
  ['home', '/'],
  ['departures', '/departures'],
  ['multi-city', '/trips'],
  ['saved', '/saved'],
  ['about', '/about'],
  ['privacy', '/privacy'],
  ['not found', '/no-such-page'],
];

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme });
    for (const [name, path] of pages) {
      test(`${name} has no axe violations`, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator('h1').first()).toBeVisible();
        await audit(page);
      });
    }
    test('results and journey have no axe violations', async ({ page }) => {
      await page.goto(JOURNEY);
      await expect(page.locator('.route').first()).toBeVisible({ timeout: 30_000 });
      await audit(page);
      await page.locator('.route').first().click();
      await expect(page.getByRole('heading', { name: 'Tickets' })).toBeVisible();
      await audit(page);
    });
  });
}
