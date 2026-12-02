// Checks URLs: HTTP status after redirects, final URL and <title>.
// Usage: node scripts/check-urls.mjs url1 url2 ...   (or JSON file with --file)
const urls = process.argv[2] === '--file' ? JSON.parse((await import('node:fs')).readFileSync(process.argv[3], 'utf8')) : process.argv.slice(2);
const UA = 'Mozilla/5.0 (compatible; VIA-link-check/1.0; +https://github.com/vatsalr26/via)';
let bad = 0;
await Promise.all(urls.map(async (url, i) => {
  await new Promise(r => setTimeout(r, i * 150));
  try {
    const r = await fetch(url, { redirect: 'follow', headers: { 'user-agent': UA, 'accept-language': 'en,fi;q=0.8' }, signal: AbortSignal.timeout(15000) });
    const html = (await r.text()).slice(0, 200000);
    const title = (/<title[^>]*>([^<]*)</i.exec(html)?.[1] ?? '').replace(/\s+/g, ' ').trim().slice(0, 90);
    if (!r.ok) bad++;
    console.log(`${r.ok ? 'OK ' : 'BAD'} ${r.status} ${url}${r.url !== url ? ` -> ${r.url}` : ''} | ${title}`);
  } catch (e) { bad++; console.log(`ERR ${url} | ${e.cause?.code ?? e.name}`); }
}));
process.exit(bad ? 1 : 0);
