/**
 * Filters data/music-genres.json down to a curated top-100 list and
 * writes it to data/music-genres-top100.json.
 *
 * To add more genres later, append names to TOP_GENRES and re-run.
 * Names must match MusicBrainz exactly (lowercase).
 */

import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dir, '..');

const TOP_GENRES = [
  // Core / broadest
  'rock', 'pop', 'hip hop', 'jazz', 'classical', 'metal', 'electronic',
  'blues', 'country', 'r&b', 'folk', 'punk', 'soul', 'reggae', 'ambient',
  'dance', 'funk', 'disco', 'gospel', 'latin', 'new age', 'orchestral',
  'experimental', 'avant-garde', 'singer-songwriter',

  // Rock subtypes
  'alternative rock', 'hard rock', 'indie rock', 'classic rock',
  'progressive rock', 'psychedelic rock', 'grunge', 'post-punk',
  'post-rock', 'shoegaze', 'noise rock', 'garage rock', 'art rock',
  'glam rock', 'blues rock', 'rockabilly', 'power pop',

  // Metal subtypes
  'heavy metal', 'black metal', 'death metal', 'thrash metal', 'doom metal',
  'metalcore', 'symphonic metal', 'folk metal',

  // Electronic subtypes
  'house', 'techno', 'trance', 'drum and bass', 'dubstep', 'edm',
  'synthwave', 'darksynth', 'chiptune', 'vaporwave', 'dark ambient',
  'ambient house', 'trip hop', 'breakbeat', 'industrial', 'dark wave',
  'lo-fi', 'lo-fi hip hop', 'chillout', 'downtempo',

  // Pop / indie
  'indie pop', 'dream pop', 'chamber pop', 'emo', 'new wave',

  // Hip hop subtypes
  'trap', 'drill', 'boom bap', 'old school hip hop', 'underground hip hop',
  'hardcore hip hop',

  // Jazz subtypes
  'jazz fusion', 'smooth jazz', 'bebop', 'cool jazz', 'free jazz',

  // Soul / R&B subtypes
  'neo soul', 'new jack swing', 'afrobeat', 'afrobeats', 'dancehall',

  // World / regional
  'bossa nova', 'samba', 'salsa', 'cumbia', 'merengue', 'bolero', 'tango',
  'flamenco', 'celtic', 'ska', 'reggaeton',

  // Classical subtypes
  'baroque', 'minimalism', 'contemporary classical', 'romantic classical',

  // Special / gaming-relevant
  'dungeon synth', 'dark jazz', 'k-pop', 'j-pop', 'indie folk',
];

const src = JSON.parse(readFileSync(resolve(ROOT, 'data', 'music-genres.json'), 'utf8'));
const byName = new Map(src.genres.map(g => [g.name.toLowerCase(), g]));

const found = [];
const missing = [];

for (const name of TOP_GENRES) {
  const genre = byName.get(name.toLowerCase());
  if (genre) {
    found.push({ id: genre.id, name: genre.name });
  } else {
    missing.push(name);
  }
}

if (missing.length) {
  console.warn(`\nNot found in MusicBrainz (${missing.length}):`);
  missing.forEach(n => console.warn(`  - ${n}`));
}

const out = {
  generated: new Date().toISOString(),
  source: 'MusicBrainz genre/all, curated to top 100',
  note: 'To add more genres, append to TOP_GENRES in scripts/filter-top-genres.mjs and re-run.',
  count: found.length,
  genres: found,
};

const outPath = resolve(ROOT, 'data', 'music-genres-top100.json');
writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log(`Wrote ${found.length} genres to data/music-genres-top100.json`);
