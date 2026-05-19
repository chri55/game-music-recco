import { TokenManager } from './tokenManager.ts';
import type { TasteProfile } from './tasteProfile.ts';
import type { GameResult } from '../../../shared/types.ts';

const IGDB_BASE = 'https://api.igdb.com/v4';

const igdbToken = new TokenManager(async () => {
  const res = await fetch(
    `https://id.twitch.tv/oauth2/token?client_id=${process.env.IGDB_CLIENT_ID}&client_secret=${process.env.IGDB_CLIENT_SECRET}&grant_type=client_credentials`,
    { method: 'POST' }
  );
  if (!res.ok) throw new Error(`IGDB token fetch failed: ${res.status}`);
  const { access_token, expires_in } = await res.json();
  return { token: access_token, expiresIn: expires_in };
});

async function igdbFetch(endpoint: string, query: string): Promise<any[]> {
  const token = await igdbToken.getToken();
  const res = await fetch(`${IGDB_BASE}${endpoint}`, {
    method: 'POST',
    headers: {
      'Client-ID': process.env.IGDB_CLIENT_ID as string,
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'text/plain',
    },
    body: query,
  });
  if (!res.ok) {
    const err = await res.text().catch(() => '');
    throw new Error(`IGDB API error ${res.status}: ${err}`);
  }
  return res.json();
}

// -------------------------------------------------------------------
// Feature mapping - IGDB genre/theme/keyword IDs
// -------------------------------------------------------------------

type IdScorer = { id: number; name: string; score: (p: TasteProfile) => number };

const GENRE_SCORERS: IdScorer[] = [
  { id: 12, name: 'RPG',
    score: p => p.energyStd * 1.5 + p.valenceStd * 1.0 + p.instrumentalness * 0.5 + (1 - p.speechiness) * 0.5 },
  { id: 31, name: 'Adventure',
    score: p => p.valenceStd * 1.0 + p.energyStd * 0.8 + p.valence * 0.5 + p.instrumentalness * 0.3 },
  { id: 25, name: 'Hack and slash',
    score: p => p.energy * 1.0 + p.instrumentalness * 1.0 - p.energyStd * 0.8 },
  { id: 7,  name: 'Music',
    score: p => p.danceability * 1.2 + p.tempo * 0.5 - p.energyStd * 0.8 - p.danceabilityStd * 0.5 },
  { id: 5,  name: 'Shooter',
    score: p => p.energy * 1.2 + p.tempo * 0.8 - p.energyStd * 0.3 },
  { id: 10, name: 'Racing',
    score: p => p.tempo * 1.5 + p.energy * 0.5 - p.energyStd * 0.3 },
  { id: 4,  name: 'Fighting',
    score: p => p.energy * 1.3 + p.tempo * 0.5 + p.instrumentalness * 0.2 },
  { id: 32, name: 'Indie',
    score: p => p.acousticness * 1.2 + p.valenceStd * 0.5 + (1 - p.instrumentalness) * 0.3 },
  { id: 9,  name: 'Puzzle',
    score: p => (1 - p.energy) * 1.5 + (1 - p.tempo) * 0.5 + p.instrumentalness * 0.3 },
  { id: 15, name: 'Strategy',
    score: p => (1 - p.energy) * 0.8 + (1 - p.tempo) * 1.2 + p.instrumentalness * 0.5 },
  { id: 13, name: 'Simulator',
    score: p => (1 - p.tempo) * 0.8 + (1 - p.danceability) * 0.8 + p.instrumentalness * 0.4 },
  { id: 11, name: 'Real Time Strategy',
    score: p => (1 - p.tempo) * 0.5 + (1 - p.valence) * 0.5 + p.instrumentalness * 0.5 + p.energyStd * 0.3 },
  // Targeted genres — specific enough to have musical signal; also used for IGDB search filtering
  { id: 35, name: 'Card & Board Game',
    score: p => (1 - p.energy) * 1.0 + (1 - p.tempo) * 0.8 + (1 - p.energyStd) * 0.6 + p.instrumentalness * 0.3 },
  { id: 34, name: 'Visual Novel',
    score: p => (1 - p.instrumentalness) * 0.6 + p.valenceStd * 0.8 + (1 - p.energy) * 0.4 - p.danceability * 0.5 },
  { id: 24, name: 'Tactical',
    score: p => (1 - p.tempo) * 1.0 + (1 - p.energy) * 0.8 + p.instrumentalness * 0.8 },
  { id:  8, name: 'Platform',
    score: p => p.valence * 0.8 + p.tempo * 0.6 + p.energy * 0.5 - p.instrumentalness * 0.3 },
  { id:  2, name: 'Point-and-click',
    score: p => (1 - p.energy) * 1.2 + p.instrumentalness * 0.8 + (1 - p.tempo) * 0.5 },
  { id: 33, name: 'Arcade',
    score: p => p.energy * 1.2 + p.tempo * 1.0 - p.energyStd * 0.8 },
];

const THEME_SCORERS: IdScorer[] = [
  // High-energy / intense themes
  { id: 1,  name: 'Action',
    score: p => p.energy * 1.5 + p.tempo * 0.5 - p.energyStd * 0.3 },
  { id: 39, name: 'Warfare',
    score: p => (1 - p.valence) * 1.2 + p.energy * 0.5 + (1 - p.mode) * 0.5 - p.danceability * 0.5 },

  // Dark / tense themes
  { id: 19, name: 'Horror',
    score: p => (1 - p.valence) * 1.5 + (1 - p.mode) * 0.8 + p.instrumentalness * 0.5 - p.energy * 0.2 },
  { id: 20, name: 'Thriller',
    score: p => (1 - p.valence) * 1.2 + p.energy * 0.5 + (1 - p.mode) * 0.3 },
  { id: 43, name: 'Mystery',
    score: p => (1 - p.valence) * 1.0 + p.instrumentalness * 1.0 + (1 - p.energy) * 0.5 + (1 - p.mode) * 0.7 - Math.max(0, p.mode - 0.45) * 1.5 - p.danceability * 0.8 },
  { id: 21, name: 'Survival',
    score: p => (1 - p.valence) * 0.8 + p.energy * 0.8 + p.energyStd * 0.5 },
  { id: 23, name: 'Stealth',
    score: p => (1 - p.energy) * 1.5 + p.instrumentalness * 1.0 + (1 - p.valence) * 0.3 + (1 - p.mode) * 0.6 - Math.max(0, p.mode - 0.45) * 1.5 - p.danceability * 1.0 },

  // Bright / social themes
  { id: 40, name: 'Party',
    score: p => p.danceability * 1.0 + p.valence * 0.7 + p.energy * 0.3 - p.instrumentalness * 0.5 },
  { id: 27, name: 'Comedy',
    score: p => p.valence * 1.5 + p.danceability * 0.5 + p.mode * 0.3 - p.instrumentalness * 0.3 },
  { id: 35, name: 'Kids',
    score: p => p.valence * 0.8 + p.mode * 0.4 + p.danceability * 0.2 - p.instrumentalness * 0.5 },

  // Atmospheric / world-building themes
  { id: 17, name: 'Fantasy',
    score: p => p.instrumentalness * 1.2 + p.energyStd * 0.8 + (1 - p.speechiness) * 0.5 + p.mode * 0.3 },
  { id: 18, name: 'Science Fiction',
    score: p => (1 - p.acousticness) * 0.8 + p.energy * 0.5 + p.instrumentalness * 1.0 + (1 - p.speechiness) * 0.3 },
  { id: 38, name: 'Open World',
    score: p => p.energyStd * 1.2 + p.valenceStd * 0.8 + p.instrumentalness * 0.8 + (1 - p.danceability) * 0.3 },
  { id: 22, name: 'Historical',
    score: p => p.acousticness * 1.0 + p.instrumentalness * 0.8 + (1 - p.tempo) * 0.5 + (1 - p.energyStd) * 0.3 },

  // Calm / strategic / narrative themes
  { id: 33, name: 'Sandbox',
    score: p => p.instrumentalness * 0.8 + p.energyStd * 0.5 + (1 - p.tempo) * 0.5 + p.valence * 0.3 },
  { id: 28, name: 'Business',
    score: p => (1 - p.energyStd) * 0.4 + (1 - p.valenceStd) * 0.4 + (1 - p.tempo) * 0.3 + p.instrumentalness * 0.2 },
  { id: 31, name: 'Drama',
    score: p => p.valenceStd * 1.2 + p.energyStd * 0.6 + (1 - p.instrumentalness) * 0.4 },
  { id: 34, name: 'Educational',
    score: p => (1 - p.energy) * 1.0 + p.instrumentalness * 0.8 + (1 - p.tempo) * 0.5 + (1 - p.speechiness) * 0.3 },
];

// Keyword IDs verified against IGDB API. See data/igdb-keywords.json for
// full list including terms not found as keywords (beat-em-up, sandbox, etc.).
const KEYWORD_SCORERS: IdScorer[] = [
  // Dark / intense subgenres
  { id: 17326, name: 'soulslike',
    score: p => (1 - p.valence) * 1.2 + p.instrumentalness * 0.8 + p.energyStd * 0.5 },
  { id: 131,   name: 'psychological horror',
    score: p => (1 - p.valence) * 1.5 + p.instrumentalness * 0.8 + (1 - p.mode) * 0.5 + (1 - p.energy) * 0.3 },
  { id: 1836,  name: 'survival horror',
    score: p => (1 - p.valence) * 1.2 + (1 - p.energy) * 0.8 + p.instrumentalness * 0.5 },
  { id: 2228,  name: 'dungeon crawler',
    score: p => (1 - p.valence) * 1.0 + p.energy * 0.8 + p.instrumentalness * 0.3 },
  { id: 537,   name: 'dark fantasy',
    score: p => p.instrumentalness * 1.2 + (1 - p.valence) * 0.8 + (1 - p.mode) * 0.5 + p.energyStd * 0.3 },

  // High energy / fast subgenres
  { id: 911,   name: 'bullet hell',
    score: p => p.energy * 1.5 + p.tempo * 1.0 - p.energyStd * 1.0 },
  { id: 416,   name: 'roguelike',
    score: p => p.energy * 1.0 + p.tempo * 1.0 - p.energyStd * 0.3 },
  { id: 17292, name: 'roguelite',
    score: p => p.energy * 1.0 + p.tempo * 1.0 - p.energyStd * 0.3 },
  { id: 660,   name: 'run and gun',
    score: p => p.energy * 1.2 + p.tempo * 0.8 - p.energyStd * 0.5 },
  { id: 26519, name: 'looter shooter',
    score: p => p.energy * 1.2 + p.tempo * 0.5 + p.energyStd * 0.3 },

  // Atmospheric / exploratory
  { id: 1697,  name: 'atmospheric',
    score: p => p.instrumentalness * 1.5 + (1 - p.energy) * 0.8 + (1 - p.tempo) * 0.5 },
  { id: 477,   name: 'metroidvania',
    score: p => p.instrumentalness * 1.2 + (1 - p.tempo) * 0.5 + p.energyStd * 0.5 },
  { id: 1493,  name: 'walking simulator',
    score: p => (1 - p.energy) * 1.5 + p.instrumentalness * 1.0 + (1 - p.tempo) * 0.5 },
  { id: 19113, name: 'space opera',
    score: p => p.instrumentalness * 1.0 + p.energyStd * 0.8 + (1 - p.speechiness) * 0.5 },

  // Narrative / social / cozy
  { id: 17268, name: 'narrative',
    score: p => p.valenceStd * 1.0 + (1 - p.instrumentalness) * 0.5 + p.energyStd * 0.3 },
  { id: 521,   name: 'jrpg',
    score: p => p.energyStd * 1.0 + p.valenceStd * 0.8 + (1 - p.speechiness) * 0.5 },
  { id: 1635,  name: 'local co-op',
    score: p => p.valence * 1.5 + p.danceability * 0.5 },
  { id: 1103,  name: 'farming',
    score: p => p.valence * 1.2 + p.acousticness * 0.8 + (1 - p.tempo) * 0.5 },

  // Setting / aesthetic
  { id: 103,   name: 'cyberpunk',
    score: p => (1 - p.acousticness) * 1.5 + p.energy * 0.8 + (1 - p.mode) * 0.3 },
  { id: 69,    name: 'post-apocalyptic',
    score: p => (1 - p.valence) * 1.0 + p.instrumentalness * 0.8 + (1 - p.mode) * 0.5 },

  // Strategic / calm subgenres
  { id: 415,   name: 'turn-based',
    score: p => (1 - p.tempo) * 1.0 + (1 - p.energy) * 0.8 + p.instrumentalness * 0.5 },
  { id: 25963, name: 'turn-based rpg',
    score: p => (1 - p.tempo) * 0.8 + (1 - p.energy) * 0.6 + p.valenceStd * 0.8 },
  { id: 1548,  name: 'turn-based tactics',
    score: p => (1 - p.tempo) * 1.2 + (1 - p.energy) * 1.0 + p.instrumentalness * 0.8 },
  { id: 50609, name: 'tactical rpg',
    score: p => (1 - p.tempo) * 1.0 + (1 - p.energy) * 0.8 + p.instrumentalness * 0.7 },
  { id: 77,    name: 'tower defense',
    score: p => (1 - p.energy) * 0.8 + (1 - p.tempo) * 0.8 + p.instrumentalness * 0.8 },
  { id: 3533,  name: 'city builder',
    score: p => p.valence * 0.8 + p.instrumentalness * 0.5 + (1 - p.energyStd) * 0.5 + (1 - p.tempo) * 0.3 },

  // Action subgenres
  { id: 43599, name: 'action-rpg',
    score: p => p.energy * 1.2 + p.tempo * 0.6 + p.energyStd * 0.5 },
  { id: 43348, name: 'action platformer',
    score: p => p.energy * 1.3 + p.tempo * 0.8 - p.energyStd * 0.5 },
  { id: 4527,  name: 'puzzle platformer',
    score: p => (1 - p.energy) * 0.8 + p.instrumentalness * 0.5 + p.valenceStd * 0.5 },

  // Setting / era / aesthetic keywords
  { id: 9,     name: 'western',
    score: p => p.acousticness * 1.2 + (1 - p.energy) * 0.5 + p.valence * 0.3 },
  { id: 1136,  name: 'noir',
    score: p => (1 - p.valence) * 1.2 + (1 - p.energy) * 0.8 + p.instrumentalness * 0.5 + (1 - p.mode) * 0.5 },
  { id: 906,   name: 'steampunk',
    score: p => (1 - p.acousticness) * 0.8 + p.energy * 0.5 + p.instrumentalness * 0.5 },
  { id: 953,   name: 'mythology',
    score: p => p.acousticness * 0.8 + p.instrumentalness * 1.0 + p.energyStd * 0.5 },
  { id: 1448,  name: 'mecha',
    score: p => (1 - p.acousticness) * 1.2 + p.energy * 1.0 + p.instrumentalness * 0.5 },
  { id: 170,   name: 'time travel',
    score: p => (1 - p.acousticness) * 0.8 + p.energyStd * 0.6 + p.instrumentalness * 0.6 },

  // Crafting / building
  { id: 510,   name: 'crafting',
    score: p => p.valence * 0.8 + p.acousticness * 0.8 + (1 - p.tempo) * 0.5 + p.instrumentalness * 0.4 },

  // Exploration / adventure settings
  { id: 999,   name: 'naval',
    score: p => p.acousticness * 0.8 + p.energy * 0.5 + p.valence * 0.4 + p.instrumentalness * 0.3 },

  // Strategic subgenres
  { id: 149,   name: 'grand strategy',
    score: p => (1 - p.tempo) * 1.3 + (1 - p.energy) * 1.0 + p.instrumentalness * 0.8 },
  { id: 52703, name: 'deck building',
    score: p => (1 - p.energy) * 0.8 + (1 - p.tempo) * 0.6 + p.instrumentalness * 0.6 },

  // Immersive sim
  { id: 43194, name: 'immersive sim',
    score: p => p.instrumentalness * 1.0 + (1 - p.energy) * 0.6 + (1 - p.valence) * 0.4 + p.energyStd * 0.4 },
];

const SENSITIVITY_FEATURES = [
  'energy', 'valence', 'danceability', 'acousticness',
  'instrumentalness', 'tempo', 'liveness', 'speechiness',
  'energyStd', 'valenceStd', 'tempoStd', 'danceabilityStd', 'instrumentalnessStd', 'mode',
] as const

function computeSensitivities(
  scorerFn: (p: TasteProfile) => number,
  profile: TasteProfile
): Record<string, number> {
  const delta = 0.1
  const result: Record<string, number> = {}
  for (const f of SENSITIVITY_FEATURES) {
    const val = profile[f] as number
    const up   = Math.min(1, val + delta)
    const down = Math.max(0, val - delta)
    const range = up - down || 0.001
    result[f] = (scorerFn({ ...profile, [f]: up }) - scorerFn({ ...profile, [f]: down })) / range
  }
  return result
}

export function allScored(scorers: IdScorer[], profile: TasteProfile) {
  return scorers
    .map(({ id, name, score }) => ({
      id,
      name,
      score: score(profile),
      sensitivities: computeSensitivities(score, profile),
    }))
    .sort((a, b) => b.score - a.score);
}

function topIds(scorers: IdScorer[], profile: TasteProfile, n: number): number[] {
  return allScored(scorers, profile).slice(0, n).map(e => e.id);
}

function topNames(scorers: IdScorer[], profile: TasteProfile, n: number): string[] {
  return allScored(scorers, profile).slice(0, n).map(e => e.name);
}

// Genres specific enough to carry musical signal — compete directly with THEME_SCORERS
// in one ranked pool. Searched via `genres = (id)` in IGDB queries.
const TARGETED_GENRE_SCORERS = GENRE_SCORERS.filter(s => [7, 24, 34, 35, 10, 4].includes(s.id));

type FieldedId = { id: number; field: 'themes' | 'genres' };

// Top N from the unified theme + targeted-genre pool, sorted by score.
function topCombined(profile: TasteProfile, n: number): Array<IdScorer & FieldedId & { scoreValue: number }> {
  return [
    ...THEME_SCORERS.map(s => ({ ...s, field: 'themes' as const })),
    ...TARGETED_GENRE_SCORERS.map(s => ({ ...s, field: 'genres' as const })),
  ]
    .map(s => ({ ...s, scoreValue: s.score(profile) }))
    .sort((a, b) => b.scoreValue - a.scoreValue)
    .slice(0, n);
}

export function selectedNames(profile: TasteProfile) {
  return {
    themes: topCombined(profile, 3).map(e => e.name),
    keywords: topNames(KEYWORD_SCORERS, profile, 3),
  };
}

export function mapToIgdbParams(profile: TasteProfile) {
  const top = topCombined(profile, 3);
  return {
    themeIds:   top.filter(e => e.field === 'themes').map(e => e.id),
    genreIds:   top.filter(e => e.field === 'genres').map(e => e.id),
    keywordIds: topIds(KEYWORD_SCORERS, profile, 3),
  };
}

export function allIgdbScores(profile: TasteProfile) {
  return {
    genreScores: allScored(GENRE_SCORERS, profile),
    themeScores: allScored(THEME_SCORERS, profile),
    keywordScores: allScored(KEYWORD_SCORERS, profile),
  };
}

// -------------------------------------------------------------------
// Platform mapping - IGDB platform IDs
// -------------------------------------------------------------------

export const IGDB_PLATFORMS: Record<string, number> = {
  pc: 6,
  macos: 14,
  linux: 3,
  'classic-mac': 115,
  'apple-ii': 75,
  ios: 39,
  android: 34,
  ps5: 167,
  ps4: 48,
  ps3: 9,
  ps2: 8,
  ps1: 7,
  'ps-vita': 46,
  psp: 38,
  'xbox-series': 169,
  'xbox-one': 49,
  'xbox-360': 12,
  xbox: 11,
  switch: 130,
  'wii-u': 41,
  wii: 5,
  gamecube: 21,
  n64: 4,
  snes: 19,
  nes: 18,
  '3ds': 37,
  ds: 20,
  dsi: 159,
  gba: 24,
  gbc: 22,
  gameboy: 33,
  'atari-2600': 59,
  'atari-5200': 66,
  'atari-7800': 60,
  'atari-8bit': 65,
  'atari-st': 63,
  'atari-lynx': 62,
  'atari-flashback': 91,
  'atari-xegs': 198,
  'commodore-amiga': 16,
};

// -------------------------------------------------------------------
// Game search
// -------------------------------------------------------------------

export interface IgdbSearchOptions {
  profile: TasteProfile;
  platforms?: string[];
  releasedAfter?: string;
  releasedBefore?: string;
  count?: number;
}

// IMDb-style Bayesian weighted rating, normalized to 0–10.
// m = prior vote count; C = assumed mean quality. Penalizes low-sample outliers.
const BAYES_M = 50;
const BAYES_C = 6.5;
function bayesianScore(rawRating: number, ratingCount: number, rawScale: 10 | 5): number {
  const rating = rawScale === 5 ? rawRating * 2 : rawRating;
  return (rating * ratingCount + BAYES_C * BAYES_M) / (ratingCount + BAYES_M);
}

// Returns all k-length combinations of arr.
function combinations<T>(arr: T[], k: number): T[][] {
  if (k === 0) return [[]]
  if (k > arr.length) return []
  const [first, ...rest] = arr
  return [
    ...combinations(rest, k - 1).map(c => [first, ...c]),
    ...combinations(rest, k),
  ]
}

// Builds tiered apicalypse WHERE expressions from most- to least-specific.
// Each item knows its own IGDB field (themes vs genres), so combinations work
// across both field types naturally.
function tierConditions(items: FieldedId[]): string[] {
  const tiers: string[] = []

  // Tiers n → 2: all k-of-n combinations, each combo AND'd together
  for (let k = items.length; k >= 2; k--) {
    const parts = combinations(items, k).map(combo =>
      combo.map(item => `${item.field} = (${item.id})`).join(' & ')
    )
    tiers.push(parts.length === 1 ? parts[0] : `(${parts.join(' | ')})`)
  }

  // Broadest tier: any one match, grouped by field for a compact OR expression
  const byField = new Map<string, number[]>()
  for (const item of items) {
    byField.set(item.field, [...(byField.get(item.field) ?? []), item.id])
  }
  const broadParts = [...byField.entries()].map(([field, ids]) => `${field} = (${ids.join(',')})`)
  if (broadParts.length) {
    tiers.push(broadParts.length === 1 ? broadParts[0] : `(${broadParts.join(' | ')})`)
  }

  return tiers
}

function mapIgdbGame(g: any): GameResult {
  const totalRating = g.total_rating ?? g.aggregated_rating ?? g.rating ?? 0;
  const totalCount  = g.total_rating_count ?? g.aggregated_rating_count ?? g.rating_count ?? 0;
  const displayRating = g.aggregated_rating ?? g.rating ?? 0;
  return {
    id: g.id,
    name: g.name,
    released: g.first_release_date
      ? new Date(g.first_release_date * 1000).toISOString().slice(0, 10)
      : '',
    rating: Math.round(displayRating) / 10,
    ratingCount: totalCount,
    popularityScore: bayesianScore(totalRating, totalCount, 10),
    genres: (g.genres ?? []).map((x: any) => x.name),
    themeTags: (g.themes ?? []).map((x: any) => x.name),
    keywordTags: (g.keywords ?? []).slice(0, 5).map((x: any) => x.name),
    image: g.cover?.url ? `https:${g.cover.url.replace('t_thumb', 't_cover_big')}` : null,
    url: g.slug ? `https://www.igdb.com/games/${g.slug}` : null,
    source: 'igdb' as const,
  }
}

export async function searchGames(options: IgdbSearchOptions): Promise<GameResult[]> {
  const { profile, platforms = [], releasedAfter, releasedBefore, count = 10 } = options;
  const items: FieldedId[] = topCombined(profile, 3).map(({ id, field }) => ({ id, field }));

  // Base conditions that apply to every tier query
  const baseConditions: string[] = [];
  const platformIds = platforms.length
    ? platforms.map(p => IGDB_PLATFORMS[p.toLowerCase()]).filter(Boolean)
    : Object.values(IGDB_PLATFORMS);
  baseConditions.push(`platforms = (${platformIds.join(',')})`);
  if (releasedAfter) {
    baseConditions.push(`first_release_date >= ${Math.floor(new Date(releasedAfter).getTime() / 1000)}`);
  }
  if (releasedBefore) {
    baseConditions.push(`first_release_date <= ${Math.floor(new Date(releasedBefore).getTime() / 1000)}`);
  }
  baseConditions.push('total_rating_count >= 10');
  baseConditions.push(`game_type = (${IGDB_MAIN_GAME_TYPES.join(',')})`);
  const baseSuffix = baseConditions.length ? ` & ${baseConditions.join(' & ')}` : '';

  const FIELDS = `
    fields name, slug, cover.url, first_release_date,
           aggregated_rating, aggregated_rating_count,
           rating, rating_count,
           total_rating, total_rating_count,
           genres.name, themes.name, keywords.name;
  `;

  async function fetchTier(themeCondition: string, limit: number): Promise<GameResult[]> {
    const query = `${FIELDS} where ${themeCondition}${baseSuffix}; sort total_rating_count desc; limit ${limit};`;
    const results = await igdbFetch('/games', query);
    return results.map(mapIgdbGame);
  }

  // Run tiered queries: all top picks → any n-1 → … → any 1, deduplicating across tiers.
  // Fetch 2× count to give the caller a wider pool to sample from non-deterministically.
  const target = count * 2;
  const tiers = tierConditions(items);
  const seen = new Set<number>();
  const games: GameResult[] = [];

  for (const tierCondition of tiers) {
    if (games.length >= target) break;
    const needed = target - games.length;
    const batch = await fetchTier(tierCondition, needed + 5);
    for (const g of batch) {
      if (!seen.has(g.id)) {
        seen.add(g.id);
        games.push(g);
        if (games.length >= target) break;
      }
    }
  }

  const result = games.slice(0, target);

  // Inject matched targeted-genre names into themeTags — they're treated as themes
  // in display and scoring, just queried via genres= in IGDB.
  const targetedGenreNames = new Set(TARGETED_GENRE_SCORERS.map(e => e.name));
  for (const game of result) {
    const matched = game.genres.filter(g => targetedGenreNames.has(g));
    if (matched.length) {
      game.themeTags = [...matched, ...game.themeTags];
    }
  }

  return result;
}

// -------------------------------------------------------------------
// Game info search - for dev ground-truth comparison
// -------------------------------------------------------------------

import type { GameInfo } from '../../../shared/types.ts';

// IGDB game_type values: 0=main_game, 1=dlc, 2=expansion, 3=bundle, 4=standalone_expansion,
// 5=mod, 6=episode, 7=season, 8=remake, 9=remaster, 10=expanded_game, 11=port, 12=fork, 13=pack, 14=update
const IGDB_MAIN_GAME_TYPES = [0, 2, 4, 8, 9, 10, 11];

export async function searchGameInfo(name: string): Promise<GameInfo[]> {
  const SEARCH_MAIN_AND_REMAKES = [0, 8, 9, 11];
  const query = `
    search "${name.replace(/"/g, '')}";
    fields name, version_title, platforms.abbreviation, cover.url,
           genres.id, genres.name, themes.id, themes.name, keywords.id, keywords.name;
    where game_type = (${SEARCH_MAIN_AND_REMAKES.join(',')});
    limit 8;
  `;
  const results = await igdbFetch('/games', query);
  return results.map((g: any): GameInfo => ({
    id: g.id,
    name: g.name,
    versionTitle: g.version_title ?? undefined,
    platforms: (g.platforms ?? []).map((p: any) => p.abbreviation).filter(Boolean),
    cover: g.cover?.url ? `https:${g.cover.url.replace('t_thumb', 't_cover_big')}` : null,
    source: 'igdb',
    genres: (g.genres ?? []).map((x: any) => ({ id: x.id, name: x.name })),
    themes: (g.themes ?? []).map((x: any) => ({ id: x.id, name: x.name })),
    keywords: (g.keywords ?? []).map((x: any) => ({ id: x.id, name: x.name })),
  }));
}

// -------------------------------------------------------------------
// Keyword search - for dev tooling
// -------------------------------------------------------------------

export async function searchKeywords(term: string): Promise<Array<{ id: number; name: string }>> {
  const query = `
    search "${term}";
    fields name;
    limit 10;
  `;
  const results = await igdbFetch('/keywords', query);
  return results.map((k: any) => ({ id: k.id, name: k.name }));
}
