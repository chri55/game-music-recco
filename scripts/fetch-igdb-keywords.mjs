/**
 * scripts/fetch-igdb-keywords.mjs  (v2)
 *
 * Fetches a comprehensive set of IGDB terms for music mapping:
 *
 *   Genres   — complete list from /genres  (~25 official IGDB genres)
 *   Themes   — complete list from /themes  (~45 official IGDB themes)
 *   Keywords — most-used keywords across top-rated games, ranked by how many
 *              games they appear on (data-driven, not hand-curated)
 *
 * Existing scorer_profiles from data/igdb-keywords.json are carried forward
 * so the embedding script keeps its enriched context for known keywords.
 *
 * Usage:
 *   node scripts/fetch-igdb-keywords.mjs
 *
 * Output:
 *   data/igdb-terms.json
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT  = resolve(__dir, '..');

// ── Load .env ──────────────────────────────────────────────────────────────

function loadEnv() {
  for (const candidate of [resolve(ROOT, '.env'), resolve(ROOT, 'server', '.env')]) {
    if (!existsSync(candidate)) continue;
    for (const line of readFileSync(candidate, 'utf8').split('\n')) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m) process.env[m[1]] ??= m[2].trim();
    }
    break;
  }
}
loadEnv();

const CLIENT_ID     = process.env.IGDB_CLIENT_ID;
const CLIENT_SECRET = process.env.IGDB_CLIENT_SECRET;
if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error('Missing IGDB_CLIENT_ID or IGDB_CLIENT_SECRET in .env');
  process.exit(1);
}

// ── Helpers ────────────────────────────────────────────────────────────────

const sleep = ms => new Promise(r => setTimeout(r, ms));

// IGDB allows 4 req/sec; 260 ms between calls keeps us safely under.
const RATE_MS = 260;

async function getToken() {
  const res = await fetch(
    `https://id.twitch.tv/oauth2/token?client_id=${CLIENT_ID}&client_secret=${CLIENT_SECRET}&grant_type=client_credentials`,
    { method: 'POST', headers: { 'Content-Length': '0' } }
  );
  if (!res.ok) throw new Error(`Token fetch failed: ${res.status}`);
  const { access_token } = await res.json();
  return access_token;
}

let _token;
async function igdb(endpoint, query) {
  await sleep(RATE_MS);
  const res = await fetch(`https://api.igdb.com/v4${endpoint}`, {
    method: 'POST',
    headers: {
      'Client-ID': CLIENT_ID,
      'Authorization': `Bearer ${_token}`,
      'Content-Type': 'text/plain',
    },
    body: query.trim(),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`IGDB ${endpoint} ${res.status}: ${text}`);
  }
  return res.json();
}

// ── Main ───────────────────────────────────────────────────────────────────

async function main() {

  // ── Carry forward scorer_profiles from the existing keywords file ─────────

  const existingPath = resolve(ROOT, 'data', 'igdb-keywords.json');
  const scorerProfile = new Map();   // id → scorer_profile string
  const inScorer      = new Set();   // ids flagged in_scorer: true

  if (existsSync(existingPath)) {
    const existing = JSON.parse(readFileSync(existingPath, 'utf8'));
    for (const k of existing.keywords ?? []) {
      if (k.id && k.scorer_profile) scorerProfile.set(k.id, k.scorer_profile);
      if (k.id && k.in_scorer)      inScorer.add(k.id);
    }
    console.log(`Loaded ${scorerProfile.size} scorer_profiles from igdb-keywords.json.\n`);
  }

  console.log('Acquiring IGDB token…');
  _token = await getToken();
  console.log('Token acquired.\n');

  // ── 1. All genres ─────────────────────────────────────────────────────────

  console.log('Fetching all IGDB genres…');
  const rawGenres = await igdb('/genres', 'fields id,name; limit 50;');
  const genres = rawGenres
    .map(g => ({ id: g.id, name: g.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  console.log(`  → ${genres.length} genres`);

  // ── 2. All themes ─────────────────────────────────────────────────────────

  console.log('Fetching all IGDB themes…');
  const rawThemes = await igdb('/themes', 'fields id,name; limit 50;');
  const themes = rawThemes
    .map(t => ({ id: t.id, name: t.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  console.log(`  → ${themes.length} themes`);

  // ── 3. Keyword IDs from popular games ─────────────────────────────────────
  //
  // Strategy: scan the most-played, well-rated games and count how often each
  // keyword ID appears. Keywords that show up on many popular games are the ones
  // that will actually appear in recommendations and are worth mapping to music.

  console.log('\nScanning popular games for term frequencies…');

  const PAGES     = 4;    // 4 × 500 = up to 2 000 games sampled
  const PAGE_SIZE = 500;
  const kwCounts    = new Map(); // keyword id → game count
  const genreCounts = new Map(); // genre id   → game count
  const themeCounts = new Map(); // theme id   → game count

  for (let page = 0; page < PAGES; page++) {
    const offset = page * PAGE_SIZE;
    process.stdout.write(`  Page ${page + 1}/${PAGES}  (offset ${offset})…`);

    // No keywords != null filter — we want genre/theme counts for ALL popular games,
    // not just those that happen to have keywords tagged.
    const games = await igdb('/games', `
      fields keywords, genres, themes;
      where total_rating >= 70 & total_rating_count >= 30;
      sort total_rating_count desc;
      limit ${PAGE_SIZE};
      offset ${offset};
    `);

    let kwInstances = 0;
    for (const game of games) {
      for (const id of game.keywords ?? []) {
        kwCounts.set(id, (kwCounts.get(id) ?? 0) + 1);
        kwInstances++;
      }
      for (const id of game.genres ?? []) {
        genreCounts.set(id, (genreCounts.get(id) ?? 0) + 1);
      }
      for (const id of game.themes ?? []) {
        themeCounts.set(id, (themeCounts.get(id) ?? 0) + 1);
      }
    }
    console.log(`  ${games.length} games, ${kwInstances} kw instances`);
  }

  // Attach game counts to genres and themes now that we have the frequency data
  for (const g of genres) g.gameCount = genreCounts.get(g.id) ?? 0;
  for (const t of themes) t.gameCount = themeCounts.get(t.id) ?? 0;

  // Keep keywords that appear on ≥ 3 games, cap at the top 300 by frequency.
  const MIN_GAME_COUNT = 3;
  const TOP_N_KEYWORDS = 300;

  const topKwIds = [...kwCounts.entries()]
    .filter(([, count]) => count >= MIN_GAME_COUNT)
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_N_KEYWORDS)
    .map(([id]) => id);

  console.log(
    `\n  ${kwCounts.size} unique IDs found; ` +
    `keeping ${topKwIds.length} with ≥${MIN_GAME_COUNT} appearances`
  );

  // ── 4. Look up keyword names in batches ───────────────────────────────────

  console.log('\nFetching keyword names…');
  const BATCH = 200; // safe id = (...) clause size
  const keywords = [];

  for (let i = 0; i < topKwIds.length; i += BATCH) {
    const batch   = topKwIds.slice(i, i + BATCH);
    const results = await igdb('/keywords', `
      fields id,name;
      where id = (${batch.join(',')});
      limit ${BATCH};
    `);
    for (const kw of results) {
      const entry = {
        id:        kw.id,
        name:      kw.name,
        gameCount: kwCounts.get(kw.id) ?? 0,
      };
      if (scorerProfile.has(kw.id)) entry.scorer_profile = scorerProfile.get(kw.id);
      if (inScorer.has(kw.id))      entry.in_scorer = true;
      keywords.push(entry);
    }
    process.stdout.write(`  ${Math.min(i + BATCH, topKwIds.length)}/${topKwIds.length}\r`);
  }
  process.stdout.write('\n');

  // Sort by frequency so most-common appear first in the file
  keywords.sort((a, b) => b.gameCount - a.gameCount);

  // ── Preview ───────────────────────────────────────────────────────────────

  console.log('\n── Genres (' + genres.length + ') — sorted by game count ──────────────────────');
  for (const g of [...genres].sort((a, b) => b.gameCount - a.gameCount)) {
    console.log(`  ${String(g.gameCount).padStart(4)}  ${g.name}`);
  }

  console.log('\n── Themes (' + themes.length + ') — sorted by game count ──────────────────────');
  for (const t of [...themes].sort((a, b) => b.gameCount - a.gameCount)) {
    console.log(`  ${String(t.gameCount).padStart(4)}  ${t.name}`);
  }

  console.log('\n── Top 40 keywords by game count ────────────────────────────────────');
  for (const kw of keywords.slice(0, 40)) {
    const profile = kw.scorer_profile ? '  ✓ profile' : '';
    console.log(`  ${String(kw.gameCount).padStart(4)}  ${kw.name}${profile}`);
  }

  // ── Write output ──────────────────────────────────────────────────────────

  const SAMPLE_SIZE = PAGES * PAGE_SIZE; // total games scanned — used as N in IDF

  const out = {
    generated: new Date().toISOString(),
    note: [
      'Genres and themes are the complete IGDB official lists.',
      `Keywords are the top ${keywords.length} most-used tags across popular games`,
      `(total_rating ≥ 70, total_rating_count ≥ 30), each appearing on ≥${MIN_GAME_COUNT} games.`,
      'scorer_profile fields are carried forward from igdb-keywords.json.',
      `sampleSize is the total games scanned — used as N when computing IDF weights.`,
    ].join(' '),
    sampleSize:   SAMPLE_SIZE,
    genreCount:   genres.length,
    themeCount:   themes.length,
    keywordCount: keywords.length,
    genres,
    themes,
    keywords,
  };

  const outPath = resolve(ROOT, 'data', 'igdb-terms.json');
  writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log(`\nWrote data/igdb-terms.json`);
  console.log(`  ${genres.length} genres  ·  ${themes.length} themes  ·  ${keywords.length} keywords`);
}

main().catch(err => { console.error(err); process.exit(1); });
