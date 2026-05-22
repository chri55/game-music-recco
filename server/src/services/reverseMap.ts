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

// Counts how often each mapped tag appears across all games (equal weight per game),
// selects the top 3 by frequency, then derives genre seeds from only those three.
export function buildReverseMap(games: RankedGame[]): ReverseMapResult {
  if (games.length === 0) return { lastfmTags: [], matchedTags: [] };

  const tagCounts = new Map<string, number>();

  for (const game of games) {
    for (const tag of [...game.themes, ...game.genres, ...game.keywords]) {
      if (!KEYWORD_TO_LASTFM_TAGS.has(tag.toLowerCase())) continue;
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  // Sort by frequency descending, shuffling within each group of equal-count tags.
  const groups = new Map<number, string[]>();
  for (const [tag, count] of tagCounts) {
    const g = groups.get(count) ?? [];
    g.push(tag);
    groups.set(count, g);
  }
  const sortedTags: [string, number][] = [...groups.entries()]
    .sort((a, b) => b[0] - a[0])
    .flatMap(([count, tags]) => shuffle(tags).map(tag => [tag, count] as [string, number]));
  const top3 = sortedTags.slice(0, 3);

  // Use all matched tags (weighted by frequency) for genre seeds so that overlapping
  // top-3 tags (e.g. three atmospheric games all pointing to "ambient") don't reduce
  // the pool below 3 genres. Top-3 tags are still used for the display matchedTags.
  const lastfmWeights = new Map<string, number>();
  for (const [tag, count] of sortedTags) {
    for (const lastfmTag of KEYWORD_TO_LASTFM_TAGS.get(tag.toLowerCase())!) {
      lastfmWeights.set(lastfmTag, (lastfmWeights.get(lastfmTag) ?? 0) + count);
    }
  }

  const lastfmTags = [...lastfmWeights.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([tag]) => tag);

  return { lastfmTags, matchedTags: top3.map(([tag]) => tag) };
}
