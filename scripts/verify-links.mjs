// Re-checks every ticket and data-source link the app shows. Run before each release.
// hsl.fi answers scripts with 403 (bot protection), so it is listed as browser-verified.
import { execFileSync } from 'node:child_process';
const { ALL_TICKET_URLS } = await import('../src/domain/data/ticket-authorities.ts');
const { SOURCES } = await import('../src/i18n/pages.ts');
const BROWSER_ONLY = /^https:\/\/www\.hsl\.fi\//;
const urls = [...new Set([...ALL_TICKET_URLS, ...SOURCES.map(s => s.url)])];
const scripted = urls.filter(u => !BROWSER_ONLY.test(u));
console.log(`Checking ${scripted.length} links (${urls.length - scripted.length} hsl.fi links need a real browser).`);
try {
  execFileSync(process.execPath, ['scripts/check-urls.mjs', ...scripted], { stdio: 'inherit' });
} catch { process.exit(1); }
