/**
 * Fetches IGDB keyword IDs for a list of common gaming terms and writes
 * them to data/igdb-keywords.json.
 *
 * Usage:
 *   node scripts/fetch-igdb-keywords.mjs
 *
 * Requires IGDB_CLIENT_ID and IGDB_CLIENT_SECRET in .env (root or server/.env).
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import https from 'https';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dir, '..');

// Load .env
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

// Simple promisified https request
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

async function searchKeyword(token, term) {
  // IGDB keywords don't support text search; use exact-name filter first,
  // then fall back to contains filter for slight spelling variations.
  for (const body of [
    `fields name; where name = "${term}"; limit 1;`,
    `fields name; where name ~ *"${term}"*; limit 5;`,
  ]) {
    const results = await httpsPost('https://api.igdb.com/v4/keywords', {
      'Client-ID': CLIENT_ID,
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'text/plain',
      'Content-Length': Buffer.byteLength(body),
    }, body);
    await new Promise(r => setTimeout(r, 260)); // rate limit between fallback too
    if (!Array.isArray(results) || results.length === 0) continue;
    const exact = results.find(r => r.name?.toLowerCase() === term.toLowerCase());
    if (exact) return { ...exact, match: 'exact' };
    if (results[0]) return { ...results[0], match: 'closest' };
  }
  return null;
}

// Terms to look up — ordered from most to least musically distinctive
const TERMS = [
  // Already in use (verify IDs)
  'soulslike',
  'roguelike',
  'roguelite',
  'metroidvania',
  'dungeon crawler',
  'beat \'em up',
  'co-op',

  // High musical signal — action / intensity
  'bullet hell',
  'hack and slash',
  'run and gun',
  'twin-stick shooter',
  'looter shooter',
  'battle royale',

  // Narrative / slow-burn
  'visual novel',
  'point and click',
  'walking simulator',
  'narrative',

  // Atmosphere / mood
  'psychological horror',
  'survival horror',
  'atmospheric',
  'dark fantasy',
  'cyberpunk',
  'post-apocalyptic',
  'space opera',

  // Strategic / calm
  'tower defense',
  'city builder',
  'turn-based strategy',
  'sandbox',
  'farming',

  // Platformer sub-genres
  'platformer',
  'puzzle platformer',
  'action platformer',

  // Multiplayer / social
  'local co-op',
  'multiplayer',
  'party game',

  // RPG sub-genres
  'jrpg',
  'action rpg',
  'tactical rpg',
];

const OUT_PATH = resolve(ROOT, 'data', 'igdb-keywords.json');

async function main() {
  const token = await getToken();
  console.log('Token acquired. Searching keywords...\n');

  const results = [];
  for (const term of TERMS) {
    const hit = await searchKeyword(token, term);
    if (hit) {
      const icon = hit.match === 'exact' ? '✓' : '~';
      console.log(`  ${icon} "${term}" → id=${hit.id}  name="${hit.name}"`);
      results.push({ search_term: term, id: hit.id, name: hit.name, match: hit.match });
    } else {
      console.log(`  ✗ "${term}" → no results`);
      results.push({ search_term: term, id: null, name: null, match: 'none' });
    }
  }

  // Sort by search_term for stable file diffs
  results.sort((a, b) => a.search_term.localeCompare(b.search_term));

  const out = {
    generated: new Date().toISOString(),
    note: 'Run `node scripts/fetch-igdb-keywords.mjs` to refresh. IDs are stable — IGDB does not reassign them.',
    keywords: results,
  };

  writeFileSync(OUT_PATH, JSON.stringify(out, null, 2));
  console.log(`\nWrote ${results.length} entries to data/igdb-keywords.json`);

  const exact = results.filter(r => r.match === 'exact').length;
  const closest = results.filter(r => r.match === 'closest').length;
  const none = results.filter(r => r.match === 'none').length;
  console.log(`  Exact: ${exact}  Closest: ${closest}  Not found: ${none}`);
}

main().catch(err => { console.error(err); process.exit(1); });
