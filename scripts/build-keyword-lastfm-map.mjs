/**
 * Builds data/keyword-lastfm-map.json
 *
 * Bridges IGDB keyword/theme → Last.fm tag by routing through the shared
 * Spotify genre name:
 *
 *   genre-keyword-map.json   →  [genre name]  →  lastfm-genre-map.json  →  Last.fm tag
 *
 * If a genre has no matching Last.fm top-100 tag, the genre name itself is
 * used as the Last.fm tag (the API accepts any tag string, not just chart entries).
 *
 * Usage:
 *   node scripts/build-keyword-lastfm-map.mjs
 */

import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dir, '..');

const { mappings: keywordMappings } = JSON.parse(
  readFileSync(resolve(ROOT, 'data', 'genre-keyword-map.json'), 'utf8')
);
const { mappings: lastfmMappings } = JSON.parse(
  readFileSync(resolve(ROOT, 'data', 'lastfm-genre-map.json'), 'utf8')
);

// Reverse map: spotify genre name (lowercase) → best Last.fm tag (highest reach first)
const genreToLastfm = new Map();
for (const entry of lastfmMappings) {
  const key = entry.spotifyGenre.toLowerCase();
  const existing = genreToLastfm.get(key);
  // Keep the highest-reach tag for each genre
  if (!existing || entry.reach > existing.reach) {
    genreToLastfm.set(key, { tag: entry.lastfmTag, reach: entry.reach });
  }
}

const fallbacks = [];
const entries = [];

for (const { keyword, igdb_id, genres } of keywordMappings) {
  const lastfmTags = genres.map(g => {
    const match = genreToLastfm.get(g.name.toLowerCase());
    if (match) return match.tag;
    // No chart entry — use the genre name directly as a Last.fm tag
    fallbacks.push(`"${g.name}" (for keyword "${keyword}") — no top-100 match, using genre name as tag`);
    return g.name;
  });

  entries.push({ keyword, igdb_id, lastfmTags });
}

if (fallbacks.length) {
  console.log('\nFallbacks (genre name used directly as Last.fm tag):');
  fallbacks.forEach(f => console.log(' ', f));
}

const out = {
  generated: new Date().toISOString(),
  note: 'Auto-generated from genre-keyword-map.json + lastfm-genre-map.json. Re-run after changing either source.',
  count: entries.length,
  mappings: entries,
};

writeFileSync(resolve(ROOT, 'data', 'keyword-lastfm-map.json'), JSON.stringify(out, null, 2));
console.log(`\nWrote ${entries.length} keyword → Last.fm tag mappings to data/keyword-lastfm-map.json`);
