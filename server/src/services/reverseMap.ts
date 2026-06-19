import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import type { RankedGame } from '../../../shared/types.ts';

const __dir = dirname(fileURLToPath(import.meta.url));

const { mappings } = JSON.parse(
  readFileSync(resolve(__dir, '../../../data/keyword-lastfm-map.json'), 'utf8')
) as {
  mappings: Array<{
    keyword: string;
    igdb_id: number | null;
    lastfmTags: string[];
  }>;
};

// keyword name (lowercase) → [lastfmTag1, lastfmTag2]
const KEYWORD_TO_LASTFM_TAGS = new Map<string, string[]>(
  mappings.map(m => [m.keyword.toLowerCase(), m.lastfmTags])
);

// ── IDF corpus frequencies ────────────────────────────────────────────────────
//
// igdb-terms.json was built by scanning 2 000 popular well-rated games.
// sampleSize = N (the corpus size used in IDF denominator).
// Each genre, theme, and keyword entry carries a gameCount — how many of those
// 2 000 games had that term.
//
// IDF formula (smoothed to avoid log(0)):
//   idf(t) = log((N + 1) / (df(t) + 1))
//
// Broad terms (Action ~1400/2000) → low IDF ≈ 0.36
// Specific terms (atmospheric ~198/2000) → high IDF ≈ 2.31
// Very niche terms (soulslike ~50/2000) → highest IDF ≈ 3.67

const igdbTerms = JSON.parse(
  readFileSync(resolve(__dir, '../../../data/igdb-terms.json'), 'utf8')
) as {
  sampleSize: number;
  genres:   Array<{ id: number; name: string; gameCount: number }>;
  themes:   Array<{ id: number; name: string; gameCount: number }>;
  keywords: Array<{ id: number; name: string; gameCount: number }>;
};

const { sampleSize } = igdbTerms;

// name (lowercase) → how many of the sampled games had that term
const TERM_FREQ = new Map<string, number>([
  ...igdbTerms.genres.map(g   => [g.name.toLowerCase(),  g.gameCount] as [string, number]),
  ...igdbTerms.themes.map(t   => [t.name.toLowerCase(),  t.gameCount] as [string, number]),
  ...igdbTerms.keywords.map(k => [k.name.toLowerCase(),  k.gameCount] as [string, number]),
]);

// Minimum df used when a term is not in our corpus (i.e., it appeared on fewer
// games than our top-300 keyword threshold). These are niche terms by definition,
// so they deserve a high IDF. df=3 → idf ≈ log(2001/4) ≈ 6.2.
const RARE_TERM_DF = 3;

function idf(termName: string): number {
  const df = TERM_FREQ.get(termName.toLowerCase()) ?? RARE_TERM_DF;
  return Math.log((sampleSize + 1) / (df + 1));
}

export interface ReverseMapResult {
  lastfmTags: string[];
  matchedTags: string[];
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Maps game keywords/themes/genres → Last.fm tags using IDF-weighted scoring.
//
// Each IGDB term's contribution is weighted by its inverse document frequency
// across the 2 000-game corpus: specific terms (soulslike, atmospheric) carry
// much more signal than broad ones (Action, Adventure) even if they appear on
// fewer of the user's games.
export function buildReverseMap(games: RankedGame[]): ReverseMapResult {
  if (games.length === 0) return { lastfmTags: [], matchedTags: [] };

  const tagScores = new Map<string, number>();

  for (const game of games) {
    for (const tag of [...game.themes, ...game.genres, ...game.keywords]) {
      if (!KEYWORD_TO_LASTFM_TAGS.has(tag.toLowerCase())) continue;
      // Each occurrence contributes idf(tag) — broad tags accumulate little even
      // if they appear on every game; niche tags punch above their raw frequency.
      tagScores.set(tag, (tagScores.get(tag) ?? 0) + idf(tag));
    }
  }

  // Sort by IDF-weighted score descending, shuffling within ties for variety.
  const groups = new Map<number, string[]>();
  for (const [tag, score] of tagScores) {
    // Round to 3 decimal places before grouping so floating-point noise doesn't
    // prevent equal scores from landing in the same bucket.
    const bucket = Math.round(score * 1000);
    const g = groups.get(bucket) ?? [];
    g.push(tag);
    groups.set(bucket, g);
  }
  const sortedTags: [string, number][] = [...groups.entries()]
    .sort((a, b) => b[0] - a[0])
    .flatMap(([bucket, tags]) =>
      shuffle(tags).map(tag => [tag, bucket / 1000] as [string, number])
    );
  const top3 = sortedTags.slice(0, 3);

  // Use all matched tags (weighted by IDF score) for Last.fm genre seeds so that
  // overlapping top-3 tags don't collapse the pool below 3 genres.
  const lastfmWeights = new Map<string, number>();
  for (const [tag, score] of sortedTags) {
    for (const lastfmTag of KEYWORD_TO_LASTFM_TAGS.get(tag.toLowerCase())!) {
      lastfmWeights.set(lastfmTag, (lastfmWeights.get(lastfmTag) ?? 0) + score);
    }
  }

  const lastfmTags = [...lastfmWeights.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([tag]) => tag);

  return { lastfmTags, matchedTags: top3.map(([tag]) => tag) };
}
