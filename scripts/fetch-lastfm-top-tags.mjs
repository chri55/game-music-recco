/**
 * Fetches the top tags on Last.fm and writes them to data/lastfm-top-tags.json.
 *
 * Usage:
 *   LASTFM_API_KEY=your_key node scripts/fetch-lastfm-top-tags.mjs
 */

import { writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dir, '../data/lastfm-top-tags.json');

const API_KEY = process.env.LASTFM_API_KEY;
if (!API_KEY) {
  console.error('Error: LASTFM_API_KEY env var is required');
  process.exit(1);
}

const res = await fetch(
  `https://ws.audioscrobbler.com/2.0/?method=chart.gettoptags&api_key=${API_KEY}&format=json&limit=100`
);
const data = await res.json();

if (data.error) {
  console.error(`Last.fm error ${data.error}: ${data.message}`);
  process.exit(1);
}

const tags = (data.tags?.tag ?? []).map((t, i) => ({
  rank: i + 1,
  name: t.name,
  reach: parseInt(t.reach, 10),
  taggings: parseInt(t.taggings, 10),
  url: t.url,
}));

const out = {
  fetched: new Date().toISOString(),
  count: tags.length,
  tags,
};

writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log(`Wrote ${tags.length} tags to data/lastfm-top-tags.json`);
