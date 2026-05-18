/**
 * Fetches all IGDB genres and themes with their game counts and prints a
 * sorted table. Use this to decide which genres/themes are worth adding as
 * scorers.
 *
 * Usage:
 *   node scripts/fetch-igdb-catalog.mjs
 *
 * Requires IGDB_CLIENT_ID and IGDB_CLIENT_SECRET in .env (root or server/.env).
 */

import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import https from 'https';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dir, '..');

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

const CLIENT_ID = process.env.IGDB_CLIENT_ID;
const CLIENT_SECRET = process.env.IGDB_CLIENT_SECRET;
if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error('Missing IGDB_CLIENT_ID or IGDB_CLIENT_SECRET in .env');
  process.exit(1);
}

function httpsPost(url, headers, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request(
      { hostname: u.hostname, path: u.pathname + u.search, method: 'POST', headers },
      res => {
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => {
          try { resolve(JSON.parse(data)); } catch { resolve(data); }
        });
      }
    );
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function getToken() {
  const data = await httpsPost(
    `https://id.twitch.tv/oauth2/token?client_id=${CLIENT_ID}&client_secret=${CLIENT_SECRET}&grant_type=client_credentials`,
    { 'Content-Length': '0' },
    ''
  );
  return data.access_token;
}

async function igdbPost(token, endpoint, body) {
  return httpsPost(`https://api.igdb.com/v4${endpoint}`, {
    'Client-ID': CLIENT_ID,
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'text/plain',
    'Content-Length': Buffer.byteLength(body),
  }, body);
}

// Only count main releases — exclude DLC, mods, episodes, etc.
const MAIN_GAME_TYPES = [0, 2, 4, 8, 9, 10, 11];
const TYPE_FILTER = `game_type = (${MAIN_GAME_TYPES.join(',')})`;

// IGDB multiquery is capped at 10 named queries per request.
const MULTIQUERY_BATCH = 10;

function buildMultiQuery(items, field) {
  return items.map(({ id }) => {
    return `query games/count "${field}-${id}" {\n  where ${field} = (${id}) & ${TYPE_FILTER};\n};`;
  }).join('\n');
}

// Batch items into groups of MULTIQUERY_BATCH and fire all batches in parallel.
async function batchCounts(token, items, field) {
  const batches = [];
  for (let i = 0; i < items.length; i += MULTIQUERY_BATCH) {
    batches.push(items.slice(i, i + MULTIQUERY_BATCH));
  }
  const results = await Promise.all(
    batches.map(batch => igdbPost(token, '/multiquery', buildMultiQuery(batch, field)))
  );
  return results.flat();
}

async function main() {
  const token = await getToken();
  console.log('Token acquired.\n');

  // 1. Fetch all genres and themes
  const [genres, themes] = await Promise.all([
    igdbPost(token, '/genres', 'fields id, name; limit 200;'),
    igdbPost(token, '/themes', 'fields id, name; limit 200;'),
  ]);

  genres.sort((a, b) => a.id - b.id);
  themes.sort((a, b) => a.id - b.id);

  console.log(`Found ${genres.length} genres, ${themes.length} themes. Fetching counts...\n`);

  // 2. Batch count queries via multiquery (max 10 queries per request)
  const [genreCounts, themeCounts] = await Promise.all([
    batchCounts(token, genres, 'genres'),
    batchCounts(token, themes, 'themes'),
  ]);

  // 3. Map alias → count
  function parseCountResults(results, field) {
    const map = {};
    for (const r of results) {
      // result name is "<field>-<id>"
      const id = parseInt(r.name.replace(`${field}-`, ''), 10);
      map[id] = r.count ?? 0;
    }
    return map;
  }

  const genreCountMap = parseCountResults(genreCounts, 'genres');
  const themeCountMap = parseCountResults(themeCounts, 'themes');

  // 4. Print sorted tables
  function printTable(label, items, countMap) {
    const rows = items
      .map(({ id, name }) => ({ id, name, count: countMap[id] ?? 0 }))
      .sort((a, b) => b.count - a.count);

    console.log(`${'─'.repeat(52)}`);
    console.log(`  ${label}`);
    console.log(`${'─'.repeat(52)}`);
    console.log(`  ${'ID'.padEnd(6)} ${'Games'.padEnd(8)} Name`);
    console.log(`  ${'─'.repeat(49)}`);
    for (const { id, name, count } of rows) {
      console.log(`  ${String(id).padEnd(6)} ${String(count).padEnd(8)} ${name}`);
    }
    console.log('');
  }

  printTable('GENRES (sorted by game count)', genres, genreCountMap);
  printTable('THEMES (sorted by game count)', themes, themeCountMap);
}

main().catch(err => { console.error(err); process.exit(1); });
