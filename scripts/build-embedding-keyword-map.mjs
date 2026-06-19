#!/usr/bin/env node
/**
 * scripts/build-embedding-keyword-map.mjs
 *
 * Reads all IGDB terms from data/igdb-terms.json (genres, themes, keywords)
 * and all Last.fm tags from data/lastfm-top-tags.json, embeds everything with
 * a local sentence-transformer model, then maps each IGDB term to its 2 closest
 * Last.fm tags by cosine similarity.
 *
 * Output is sorted by top similarity score descending — terms at the top have
 * the strongest, most confident music-genre mapping and are the best candidates
 * to wire into the recommendation pipeline.
 *
 * Key trick: keywords that have a scorer_profile (a short musical description
 * like "cyberpunk: electronic, energetic, dark") embed with much richer context
 * than the bare name, producing far more reliable matches.
 *
 * Usage:
 *   node scripts/build-embedding-keyword-map.mjs
 *   npm run build:embedding-map
 *
 * Requires:
 *   data/igdb-terms.json        (run fetch-igdb-keywords.mjs first)
 *   data/lastfm-top-tags.json   (run fetch-lastfm-top-tags.mjs first)
 *
 * Output:
 *   data/keyword-lastfm-embedding-map.json
 */

import { pipeline } from '@xenova/transformers';
import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT  = resolve(__dir, '..');

const MODEL = 'Xenova/all-MiniLM-L6-v2';

// ── Load source data ───────────────────────────────────────────────────────

const igdbTerms = JSON.parse(
  readFileSync(resolve(ROOT, 'data', 'igdb-terms.json'), 'utf8')
);
const { tags: lastfmTopTags } = JSON.parse(
  readFileSync(resolve(ROOT, 'data', 'lastfm-top-tags.json'), 'utf8')
);

// ── Build the items list ───────────────────────────────────────────────────
//
// Each item carries: type, id, name, gameCount?, and the text that will
// actually be embedded. scorer_profile gives the model musical context;
// bare names go in as-is (they'll score lower — that's informative too).

const items = [
  ...igdbTerms.genres.map(g => ({
    type: 'genre',
    id:   g.id,
    name: g.name,
    embedText: g.name,
  })),
  ...igdbTerms.themes.map(t => ({
    type: 'theme',
    id:   t.id,
    name: t.name,
    embedText: t.name,
  })),
  ...igdbTerms.keywords.map(k => ({
    type:      'keyword',
    id:        k.id,
    name:      k.name,
    gameCount: k.gameCount,
    // Prepend name so the model sees both label + musical description
    embedText: k.scorer_profile ? `${k.name}: ${k.scorer_profile}` : k.name,
  })),
];

// ── Filter Last.fm tags ────────────────────────────────────────────────────
//
// Drop pure user-behaviour tags that could never be useful music genre seeds.

const SKIP_TAGS = new Set([
  'seen live', 'bookmark', 'albums I own',
  'under 2000 listeners', 'favorites', 'cover',
]);

const lfmTags = lastfmTopTags
  .filter(t => !SKIP_TAGS.has(t.name))
  .map(t => t.name);

// ── Embed ──────────────────────────────────────────────────────────────────

console.log(`Loading model ${MODEL}`);
console.log('(First run downloads ~80 MB — subsequent runs use the local cache)\n');

const extractor = await pipeline('feature-extraction', MODEL, { quantized: true });

async function embedBatched(texts, label) {
  const CHUNK = 64;
  const vecs  = [];
  for (let i = 0; i < texts.length; i += CHUNK) {
    const chunk = texts.slice(i, i + CHUNK);
    process.stdout.write(`  ${label}: ${i + chunk.length}/${texts.length}\r`);
    const out = await extractor(chunk, { pooling: 'mean', normalize: true });
    vecs.push(...out.tolist());
  }
  process.stdout.write('\n');
  return vecs;
}

console.log(`Embedding ${lfmTags.length} Last.fm tags…`);
const tagVecs = await embedBatched(lfmTags, 'tags');

console.log(`Embedding ${items.length} IGDB terms (${igdbTerms.genres.length} genres, ${igdbTerms.themes.length} themes, ${igdbTerms.keywords.length} keywords)…`);
const itemVecs = await embedBatched(items.map(it => it.embedText), 'terms');

// ── Cosine similarity ──────────────────────────────────────────────────────
// Vectors are L2-normalised by { normalize: true }, so cosine sim = dot product.

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

// ── Build mappings, sort by top score ─────────────────────────────────────

const mappings = items.map((item, i) => {
  const sims = lfmTags.map((tag, ti) => ({
    tag,
    score: dot(itemVecs[i], tagVecs[ti]),
  }));
  sims.sort((a, b) => b.score - a.score);

  const top2   = sims.slice(0, 2);
  const entry  = {
    type:       item.type,
    id:         item.id,
    name:       item.name,
    lastfmTags: top2.map(s => s.tag),
    scores:     top2.map(s => parseFloat(s.score.toFixed(3))),
  };
  if (item.gameCount !== undefined) entry.gameCount = item.gameCount;
  // Include embedText only when it's richer than just the name (easy audit trail)
  if (item.embedText !== item.name)  entry.embedText = item.embedText;
  return entry;
});

// Sort strongest match first — these are the highest-confidence candidates
// for wiring into the music recommendation pipeline.
mappings.sort((a, b) => b.scores[0] - a.scores[0]);

// ── Console preview ────────────────────────────────────────────────────────

console.log('\n── Top 40 by confidence ────────────────────────────────────────────────────');
console.log(
  'score'.padEnd(7) +
  'type'.padEnd(9) +
  'name'.padEnd(28) +
  'lastfm tag 1'.padEnd(26) +
  'lastfm tag 2'
);
console.log('─'.repeat(90));
for (const m of mappings.slice(0, 40)) {
  console.log(
    String(m.scores[0]).padEnd(7) +
    m.type.padEnd(9) +
    m.name.padEnd(28) +
    (m.lastfmTags[0] ?? '').padEnd(26) +
    (m.lastfmTags[1] ?? '')
  );
}

const profileCount = mappings.filter(m => m.embedText).length;
console.log(`\n${profileCount}/${mappings.length} items embedded with scorer_profile context`);

// ── Write output ───────────────────────────────────────────────────────────

const out = {
  generated:  new Date().toISOString(),
  model:      MODEL,
  note: [
    'Sorted by top cosine similarity score descending.',
    'Terms at the top are the strongest candidates to wire into music mapping.',
    'embedText field (when present) shows the enriched text used for embedding.',
  ].join(' '),
  termCount:   mappings.length,
  tagPoolSize: lfmTags.length,
  breakdown: {
    genres:   igdbTerms.genres.length,
    themes:   igdbTerms.themes.length,
    keywords: igdbTerms.keywords.length,
  },
  mappings,
};

const outPath = resolve(ROOT, 'data', 'keyword-lastfm-embedding-map.json');
writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log(`\nWrote ${mappings.length} term → Last.fm mappings to data/keyword-lastfm-embedding-map.json`);
