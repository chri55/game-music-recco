/**
 * Fetches all genres from MusicBrainz and writes them to
 * data/music-genres.json.
 *
 * Usage:
 *   node scripts/fetch-music-genres.mjs
 *
 * No API key required. MusicBrainz asks for a descriptive User-Agent.
 */

import { writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dir, '..');
const OUT_PATH = resolve(ROOT, 'data', 'music-genres.json');

const BASE = 'https://musicbrainz.org/ws/2/genre/all?fmt=json';
const HEADERS = { 'User-Agent': 'game-music-rec/0.1 (cpaultill@gmail.com)' };
const PAGE_SIZE = 100;

async function fetchPage(offset) {
  const res = await fetch(`${BASE}&limit=${PAGE_SIZE}&offset=${offset}`, { headers: HEADERS });
  if (!res.ok) throw new Error(`MusicBrainz error ${res.status} at offset ${offset}`);
  return res.json();
}

async function main() {
  // First page also tells us the total count
  const first = await fetchPage(0);
  const total = first['genre-count'];
  const genres = [...first.genres];
  console.log(`Total genres: ${total}. Fetching...`);

  for (let offset = PAGE_SIZE; offset < total; offset += PAGE_SIZE) {
    process.stdout.write(`\r  ${genres.length} / ${total}`);
    const page = await fetchPage(offset);
    genres.push(...page.genres);
    // MusicBrainz rate limit: 1 req/sec for anonymous clients
    await new Promise(r => setTimeout(r, 1100));
  }

  genres.sort((a, b) => a.name.localeCompare(b.name));

  const out = {
    generated: new Date().toISOString(),
    source: 'MusicBrainz genre/all',
    count: genres.length,
    genres: genres.map(g => ({ id: g.id, name: g.name })),
  };

  writeFileSync(OUT_PATH, JSON.stringify(out, null, 2));
  console.log(`\nWrote ${genres.length} genres to data/music-genres.json`);
}

main().catch(err => { console.error(err); process.exit(1); });
