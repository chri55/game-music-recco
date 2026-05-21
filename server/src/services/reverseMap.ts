import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import type { RankedGame } from '../../../shared/types.ts';

const __dir = dirname(fileURLToPath(import.meta.url));

const { mappings } = JSON.parse(
  readFileSync(resolve(__dir, '../../../data/genre-keyword-map.json'), 'utf8')
) as {
  mappings: Array<{
    keyword: string;
    igdb_id: number | null;
    genres: Array<{ id: string; name: string }>;
  }>;
};

// keyword name (lowercase) → [genre1, genre2]
const KEYWORD_TO_GENRES = new Map<string, string[]>(
  mappings.map(m => [m.keyword.toLowerCase(), m.genres.map(g => g.name)])
);

export interface ReverseMapResult {
  genreSeeds: string[];
  matchedTags: string[];
}

// Counts how often each mapped tag appears across all games (equal weight per game),
// selects the top 3 by frequency, then derives genre seeds from only those three.
export function buildReverseMap(games: RankedGame[]): ReverseMapResult {
  if (games.length === 0) return { genreSeeds: [], matchedTags: [] };

  const tagCounts = new Map<string, number>();

  for (const game of games) {
    for (const tag of [...game.themes, ...game.genres, ...game.keywords]) {
      if (!KEYWORD_TO_GENRES.has(tag.toLowerCase())) continue;
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  const sortedTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]);
  const top3 = sortedTags.slice(0, 3);

  console.log({top3});

  // Use all matched tags (weighted by frequency) for genre seeds so that overlapping
  // top-3 tags (e.g. three atmospheric games all pointing to "ambient") don't reduce
  // the pool below 3 genres. Top-3 tags are still used for the display matchedTags.
  const genreWeights = new Map<string, number>();
  for (const [tag, count] of sortedTags) {
    for (const genre of KEYWORD_TO_GENRES.get(tag.toLowerCase())!) {
      genreWeights.set(genre, (genreWeights.get(genre) ?? 0) + count);
    }
  }

  const genreSeeds = [...genreWeights.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([genre]) => genre);

  return { genreSeeds, matchedTags: top3.map(([tag]) => tag) };
}
