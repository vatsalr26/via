// Downloads the Digitransit routing GraphQL schema (introspection) and writes it as SDL.
// Usage: node --env-file=.env.local scripts/fetch-schema.mjs
import { writeFileSync } from 'node:fs';
import { getIntrospectionQuery, buildClientSchema, printSchema } from 'graphql';

const key = process.env.DIGITRANSIT_KEY;
if (!key) throw new Error('DIGITRANSIT_KEY is not set');
const res = await fetch('https://api.digitransit.fi/routing/v2/finland/gtfs/v1', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'digitransit-subscription-key': key },
  body: JSON.stringify({ query: getIntrospectionQuery({ descriptions: true }) }),
});
if (!res.ok) throw new Error(`Introspection failed: HTTP ${res.status}`);
const { data, errors } = await res.json();
if (errors) throw new Error(errors[0].message);
const sdl = printSchema(buildClientSchema(data));
writeFileSync(new URL('../src/providers/digitransit/schema.graphql', import.meta.url), `# Digitransit routing API (OTP2 GTFS GraphQL), fetched ${new Date().toISOString().slice(0, 10)}\n${sdl}\n`);
console.log('schema written,', sdl.length, 'chars');
