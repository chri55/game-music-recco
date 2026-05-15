import type { TasteProfile } from './tasteProfile.ts';

type ScoredEntry = { slug: string; score: number };

const GENRE_SCORERS: Array<{ slug: string; score: (p: TasteProfile) => number }> = [
  { slug: 'action',     score: p => p.energy * 1.5 + p.tempo * 0.5 },
  { slug: 'shooter',   score: p => p.energy * 1.2 + p.tempo * 0.8 },
  { slug: 'racing',    score: p => p.tempo * 1.5 + p.energy * 0.5 },
  { slug: 'casual',    score: p => p.danceability * 1.0 + p.valence * 0.5 },
  { slug: 'indie',     score: p => p.acousticness * 1.5 },
  { slug: 'adventure', score: p => p.valence * 0.5 + p.instrumentalness * 0.5 },
  { slug: 'puzzle',    score: p => (1 - p.energy) * 1.5 + (1 - p.tempo) * 0.5 },
  { slug: 'strategy',  score: p => (1 - p.energy) * 0.8 + (1 - p.tempo) * 1.2 },
  { slug: 'rpg',       score: p => (1 - p.tempo) * 1.5 + (1 - p.energy) * 0.5 },
  { slug: 'simulation',score: p => (1 - p.tempo) * 0.8 + (1 - p.danceability) * 0.8 },
];

const TAG_SCORERS: Array<{ slug: string; score: (p: TasteProfile) => number }> = [
  { slug: 'horror',          score: p => (1 - p.valence) * 2.0 },
  { slug: 'dark',            score: p => (1 - p.valence) * 1.5 },
  { slug: 'atmospheric',     score: p => (1 - p.valence) * 0.8 + (1 - p.energy) * 0.8 },
  { slug: 'roguelike',       score: p => p.tempo * 1.2 + p.energy * 0.5 },
  { slug: 'turn-based',      score: p => (1 - p.tempo) * 1.5 },
  { slug: 'hack-and-slash',  score: p => p.energy * 1.5 + p.danceability * 0.5 },
  { slug: 'rhythm',          score: p => p.danceability * 2.0 },
  { slug: 'exploration',     score: p => (1 - p.danceability) * 1.0 + p.instrumentalness * 0.5 },
  { slug: 'walking-simulator', score: p => p.instrumentalness * 1.0 + (1 - p.energy) * 0.5 },
];

function topN(scorers: typeof GENRE_SCORERS, profile: TasteProfile, n: number): string[] {
  return scorers
    .map(({ slug, score }): ScoredEntry => ({ slug, score: score(profile) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map(e => e.slug);
}

export function mapToRawgParams(profile: TasteProfile, topGenres = 2, topTags = 2) {
  return {
    genres: topN(GENRE_SCORERS, profile, topGenres),
    tags: topN(TAG_SCORERS, profile, topTags),
  };
}
