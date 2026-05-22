/**
 * Builds data/lastfm-genre-map.json — maps each Last.fm top tag to its best
 * matching genre from data/music-genres-top100.json (the Spotify-compatible list).
 *
 * null  = not a genre tag (e.g. "seen live", "female vocalists") — skip when searching.
 * false = is a genre but has no good match in the curated list yet — add one if needed.
 *
 * Re-run after editing MAP or updating either source file:
 *   node scripts/build-lastfm-genre-map.mjs
 */

import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dir, '..');

// Last.fm tag name (lowercase) → genre name from music-genres-top100.json
//   null  = not a genre tag, ignore entirely
//   false = genre tag but no suitable match yet (will be flagged as a warning)
const MAP = {
  // ── Confirmed genre tags ──────────────────────────────────────────────────
  'rock':                 'rock',
  'electronic':          'electronic',
  'alternative':         'alternative rock',
  'pop':                 'pop',
  'indie':               'indie rock',
  'metal':               'heavy metal',
  'alternative rock':    'alternative rock',
  'jazz':                'jazz',
  'classic rock':        'classic rock',
  'ambient':             'ambient',
  'experimental':        'experimental',
  'folk':                'folk',
  'indie rock':          'indie rock',
  'punk':                'punk',
  'hip-hop':             'hip hop',
  'hard rock':           'hard rock',
  'black metal':         'black metal',
  'singer-songwriter':   'singer-songwriter',
  'dance':               'dance',
  'death metal':         'death metal',
  'progressive rock':    'progressive rock',
  'heavy metal':         'heavy metal',
  'soul':                'soul',
  'chillout':            'chillout',
  'electronica':         'electronic',
  'rap':                 'hip hop',
  'industrial':          'industrial',
  'punk rock':           'punk',
  'classical':           'classical',
  'soundtrack':          'orchestral',
  'blues':               'blues',
  'thrash metal':        'thrash metal',
  'metalcore':           'metalcore',
  'psychedelic':         'psychedelic rock',
  'acoustic':            'folk',
  'hip hop':             'hip hop',
  'post-rock':           'post-rock',
  'house':               'house',
  'techno':              'techno',
  'new wave':            'new wave',
  'funk':                'funk',
  'trance':              'trance',
  'post-punk':           'post-punk',
  'indie pop':           'indie pop',
  'reggae':              'reggae',
  'electro':             'electronic',
  'trip-hop':            'trip hop',
  'rnb':                 'r&b',
  'country':             'country',
  'power metal':         'symphonic metal',
  'melodic death metal': 'death metal',
  'downtempo':           'downtempo',
  'emo':                 'emo',
  'doom metal':          'doom metal',
  'psychedelic rock':    'psychedelic rock',
  'synthpop':            'synthwave',
  'noise':               'noise rock',
  'dark ambient':        'dark ambient',
  'idm':                 'electronic',
  'grunge':              'grunge',
  'jazz fusion':         'jazz fusion',
  'gothic metal':        'doom metal',
  'gothic':              'dark wave',
  'pop rock':            'rock',
  'britpop':             'indie rock',
  'post-hardcore':       'punk',
  'screamo':             'punk',
  'lounge':              'jazz',
  'nu metal':            'heavy metal',
  'grindcore':           'death metal',
  'j-pop':               'j-pop',
  'instrumental':        'ambient',
  'hardcore':            'punk',
  'progressive metal':   'symphonic metal',

  // ── Not genre tags — skip ─────────────────────────────────────────────────
  'seen live':              null,
  'female vocalists':       null,
  'male vocalists':         null,
  'bookmark':               null,
  'japanese':               null,
  'german':                 null,
  'american':               null,
  'british':                null,
  'russian':                null,
  'french':                 null,
  'swedish':                null,
  'cover':                  null,
  'guitar':                 null,
  'piano':                  null,
  'beautiful':              null,
  'love':                   null,
  'mellow':                 null,
  'favorites':              null,
  'albums i own':           null,
  'under 2000 listeners':   null,
  '80s':                    null,
  '90s':                    null,
  '70s':                    null,
  '60s':                    null,
  '00s':                    null,
  'oldies':                 null,
};

const { genres } = JSON.parse(readFileSync(resolve(ROOT, 'data', 'music-genres-top100.json'), 'utf8'));
const { tags }   = JSON.parse(readFileSync(resolve(ROOT, 'data', 'lastfm-top-tags.json'), 'utf8'));

const genreByName = new Map(genres.map(g => [g.name.toLowerCase(), g]));

const entries = [];
const warnings = [];
const unmapped = [];

for (const tag of tags) {
  const key = tag.name.toLowerCase();
  const mapped = MAP[key];

  if (!(key in MAP)) {
    unmapped.push(tag.name);
    continue;
  }

  if (mapped === null) continue; // intentionally skipped non-genre tag

  if (mapped === false) {
    warnings.push(`No genre match defined for: "${tag.name}"`);
    continue;
  }

  const genre = genreByName.get(mapped.toLowerCase());
  if (!genre) {
    warnings.push(`Genre not found in top100: "${mapped}" (for Last.fm tag "${tag.name}")`);
  }

  entries.push({
    lastfmTag: tag.name,
    reach: tag.reach,
    taggings: tag.taggings,
    spotifyGenre: genre ? genre.name : mapped,
    genreId: genre?.id ?? null,
  });
}

if (warnings.length) {
  console.warn('\nWarnings:');
  warnings.forEach(w => console.warn(' ', w));
}

if (unmapped.length) {
  console.warn('\nTags not in MAP (add them or ignore):');
  unmapped.forEach(t => console.warn(' ', t));
}

const out = {
  generated: new Date().toISOString(),
  note: 'Edit MAP in scripts/build-lastfm-genre-map.mjs to update mappings, then re-run.',
  count: entries.length,
  mappings: entries,
};

writeFileSync(resolve(ROOT, 'data', 'lastfm-genre-map.json'), JSON.stringify(out, null, 2));
console.log(`\nWrote ${entries.length} Last.fm tag → genre mappings to data/lastfm-genre-map.json`);
