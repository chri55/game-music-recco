/**
 * Builds data/genre-keyword-map.json — a mapping from each IGDB theme/keyword
 * to the 2 most recognizable music genres that fit its sonic/mood profile.
 *
 * Genre names must match entries in data/music-genres-top100.json exactly.
 * Re-run whenever either source file changes.
 *
 * Usage:
 *   node scripts/build-genre-keyword-map.mjs
 */

import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dir, '..');

// keyword name → [primary genre, secondary genre]
// Ordered: best fit first. Both genres must exist in music-genres-top100.json.
const MAP = {
  // ── IGDB themes ──────────────────────────────────────────────────────
  'Warfare':         ['heavy metal', 'industrial'],
  'Horror':          ['dark ambient', 'doom metal'],
  'Thriller':        ['industrial', 'dark wave'],
  'Mystery':         ['dark jazz', 'dark ambient'],
  'Survival':        ['industrial', 'heavy metal'],
  'Stealth':         ['ambient', 'trip hop'],
  'Party':           ['edm', 'dance'],
  'Comedy':          ['pop', 'funk'],
  'Kids':            ['pop', 'indie pop'],
  'Fantasy':         ['orchestral', 'folk'],
  'Science Fiction': ['synthwave', 'ambient'],
  'Open World':      ['ambient', 'new age'],
  'Historical':      ['classical', 'baroque'],
  'Sandbox':         ['ambient', 'folk'],
  'Business':        ['jazz', 'bossa nova'],
  'Drama':           ['singer-songwriter', 'folk'],
  'Educational':     ['ambient', 'classical'],

  // ── IGDB keywords ────────────────────────────────────────────────────
  // Action / high intensity
  'bullet hell':        ['drum and bass', 'electronic'],
  'run and gun':        ['drum and bass', 'hard rock'],
  'action platformer':  ['punk', 'electronic'],
  'action-rpg':         ['metal', 'electronic'],
  'looter shooter':     ['hard rock', 'electronic'],
  'hack and slash':     ['metal', 'hard rock'],
  'beat \'em up':       ['hard rock', 'metal'],
  'twin-stick shooter': ['electronic', 'drum and bass'],
  'battle royale':      ['hip hop', 'electronic'],

  // Dark / horror / desolate
  'psychological horror': ['dark ambient', 'industrial'],
  'survival horror':      ['dark ambient', 'ambient'],
  'post-apocalyptic':     ['dark ambient', 'industrial'],
  'soulslike':            ['dark ambient', 'dungeon synth'],
  'dungeon crawler':      ['dungeon synth', 'dark ambient'],
  'dark fantasy':         ['orchestral', 'dark ambient'],

  // Atmospheric / exploratory
  'atmospheric':       ['ambient', 'dark ambient'],
  'walking simulator': ['ambient', 'new age'],
  'metroidvania':      ['ambient', 'electronic'],
  'immersive sim':     ['trip hop', 'dark ambient'],

  // Strategic / calm
  'turn-based':         ['classical', 'jazz'],
  'turn-based rpg':     ['classical', 'jazz'],
  'turn-based tactics': ['classical', 'dark ambient'],
  'tactical rpg':       ['classical', 'jazz'],
  'tower defense':      ['classical', 'ambient'],
  'grand strategy':     ['classical', 'baroque'],
  'deck building':      ['jazz', 'classical'],
  'city builder':       ['classical', 'ambient'],

  // Narrative / emotional
  'narrative':        ['indie pop', 'singer-songwriter'],
  'visual novel':     ['classical', 'indie pop'],
  'point and click':  ['ambient', 'folk'],

  // RPG / adventure
  'jrpg':       ['j-pop', 'orchestral'],
  'roguelike':  ['drum and bass', 'electronic'],
  'roguelite':  ['drum and bass', 'electronic'],
  'space opera': ['orchestral', 'classical'],

  // Social / casual
  'local co-op':    ['dance', 'pop'],
  'party game':     ['pop', 'dance'],
  'multiplayer':    ['rock', 'pop'],
  'co-op':          ['rock', 'pop'],
  'sandbox':        ['rock', 'electronic'],
  'platformer':     ['chiptune', 'electronic'],
  'puzzle platformer': ['indie pop', 'chiptune'],

  // Aesthetic / setting
  'cyberpunk':   ['synthwave', 'darksynth'],
  'steampunk':   ['industrial', 'dark wave'],
  'noir':        ['jazz', 'trip hop'],
  'western':     ['country', 'blues'],
  'mythology':   ['celtic', 'orchestral'],
  'mecha':       ['synthwave', 'industrial'],
  'naval':       ['celtic', 'folk'],
  'time travel': ['synthwave', 'ambient'],
  'crafting':    ['folk', 'indie folk'],
  'farming':     ['folk', 'indie folk'],
};

const genres = JSON.parse(readFileSync(resolve(ROOT, 'data', 'music-genres-top100.json'), 'utf8'));
const keywords = JSON.parse(readFileSync(resolve(ROOT, 'data', 'igdb-keywords.json'), 'utf8'));

const genreByName = new Map(genres.genres.map(g => [g.name.toLowerCase(), g]));
const keywordByName = new Map(keywords.keywords.map(k => [k.name.toLowerCase(), k]));

const entries = [];
const warnings = [];

for (const [kwName, [g1, g2]] of Object.entries(MAP)) {
  const kw = keywordByName.get(kwName.toLowerCase());
  const genre1 = genreByName.get(g1.toLowerCase());
  const genre2 = genreByName.get(g2.toLowerCase());

  if (!genre1) warnings.push(`Genre not found: "${g1}" (for keyword "${kwName}")`);
  if (!genre2) warnings.push(`Genre not found: "${g2}" (for keyword "${kwName}")`);

  entries.push({
    keyword: kwName,
    igdb_id: kw?.id ?? null,
    genres: [
      genre1 ? { id: genre1.id, name: genre1.name } : { id: null, name: g1 },
      genre2 ? { id: genre2.id, name: genre2.name } : { id: null, name: g2 },
    ],
  });
}

if (warnings.length) {
  console.warn('Warnings:');
  warnings.forEach(w => console.warn(' ', w));
}

const out = {
  generated: new Date().toISOString(),
  note: 'Edit MAP in scripts/build-genre-keyword-map.mjs to update mappings, then re-run.',
  count: entries.length,
  mappings: entries,
};

writeFileSync(resolve(ROOT, 'data', 'genre-keyword-map.json'), JSON.stringify(out, null, 2));
console.log(`Wrote ${entries.length} keyword→genre mappings to data/genre-keyword-map.json`);
