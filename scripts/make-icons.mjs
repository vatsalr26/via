// Renders the app icons with Playwright (no image tooling needed). Run: node scripts/make-icons.mjs
import { chromium } from '@playwright/test';

const html = (size, pad) => `<!doctype html><html><body style="margin:0">
<div style="width:${size}px;height:${size}px;background:#1435C8;display:grid;place-items:center;${pad ? '' : `border-radius:${size * 0.22}px;`}">
<span style="font:700 ${size * (pad ? 0.2 : 0.26)}px/1 'Helvetica Neue',Arial,sans-serif;color:#fff;letter-spacing:${size * 0.04}px;padding-left:${size * 0.04}px">VIA</span></div></body></html>`;

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
for (const [name, size, pad] of [['icon-192', 192, false], ['icon-512', 512, false], ['maskable-512', 512, true], ['apple-180', 180, true]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(html(size, pad));
  await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: !pad });
}
await browser.close();
console.log('icons written');
