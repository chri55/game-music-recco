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
  { id: 7,  name: 'Music / Rhythm',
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
];

const THEME_SCORERS: IdScorer[] = [
  { id: 1,  name: 'Action',
    score: p => p.energy * 1.5 + p.tempo * 0.5 - p.energyStd * 0.3 },
  { id: 19, name: 'Horror',
    score: p => (1 - p.valence) * 1.5 + (1 - p.mode) * 0.5 + p.instrumentalness * 0.3 },
  { id: 20, name: 'Thriller',
    score: p => (1 - p.valence) * 1.2 + p.energy * 0.5 + (1 - p.mode) * 0.3 },
  { id: 21, name: 'Survival',
    score: p => (1 - p.valence) * 0.8 + p.energy * 0.8 + p.energyStd * 0.3 },
  { id: 38, name: 'Open world',
    score: p => p.energyStd * 1.0 + p.valenceStd * 0.5 + p.instrumentalness * 0.8 + (1 - p.danceability) * 0.3 },
  { id: 40, name: 'Party',
    score: p => p.danceability * 1.5 + p.valence * 1.0 },
  { id: 23, name: 'Stealth',
    score: p => (1 - p.energy) * 1.5 + p.instrumentalness * 0.8 },
  { id: 17, name: 'Fantasy',
    score: p => p.instrumentalness * 1.2 + p.energyStd * 0.5 + (1 - p.speechiness) * 0.5 + p.mode * 0.3 },
  { id: 18, name: 'Science Fiction',
    score: p => (1 - p.acousticness) * 1.5 + p.energy * 0.5 },
];

// Keyword IDs - verify with: GET /api/v1/dev/keywords?search=<term>
// Listed IDs are best-effort; use the dev tool to confirm and correct them.
const KEYWORD_SCORERS: IdScorer[] = [
  { id: 4004, name: 'soulslike',
    score: p => (1 - p.valence) * 1.2 + p.instrumentalness * 0.8 + p.energyStd * 0.5 },
  { id: 493,  name: 'roguelike',
    score: p => p.energy * 1.0 + p.tempo * 1.0 },
  { id: 4171, name: 'roguelite',
    score: p => p.energy * 1.0 + p.tempo * 1.0 },
  { id: 2755, name: 'metroidvania',
    score: p => p.instrumentalness * 1.2 + (1 - p.tempo) * 0.5 + p.energyStd * 0.5 },
  { id: 1372, name: 'dungeon crawler',
    score: p => (1 - p.valence) * 1.0 + p.energy * 0.8 + p.instrumentalness * 0.3 },
  { id: 5,    name: 'beat-em-up',
    score: p => p.energy * 1.5 + p.tempo * 0.5 - p.energyStd * 0.3 },
  { id: 858,  name: 'co-op',
    score: p => p.valence * 1.5 + p.danceability * 0.5 },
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

export function mapToIgdbParams(profile: TasteProfile) {
  return {
    genreIds: topIds(GENRE_SCORERS, profile, 2),
    themeIds: topIds(THEME_SCORERS, profile, 1),
    keywordIds: topIds(KEYWORD_SCORERS, profile, 2),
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

export async function searchGames(options: IgdbSearchOptions): Promise<GameResult[]> {
  const { profile, platforms = [], releasedAfter, releasedBefore, count = 10 } = options;
  const { genreIds, themeIds, keywordIds } = mapToIgdbParams(profile);

  const conditions: string[] = [];

  // OR keywords with genres so they expand rather than narrow results
  const genreOrKeyword: string[] = [];
  if (genreIds.length) genreOrKeyword.push(`genres = (${genreIds.join(',')})`);
  if (keywordIds.length) genreOrKeyword.push(`keywords = (${keywordIds.join(',')})`);
  if (genreOrKeyword.length === 1) conditions.push(genreOrKeyword[0]);
  if (genreOrKeyword.length === 2) conditions.push(`(${genreOrKeyword.join(' | ')})`);

  if (themeIds.length) conditions.push(`themes = (${themeIds.join(',')})`);

  const platformIds = platforms
    .map(p => IGDB_PLATFORMS[p.toLowerCase()])
    .filter(Boolean);
  if (platformIds.length) conditions.push(`platforms = (${platformIds.join(',')})`);

  if (releasedAfter) {
    conditions.push(`first_release_date >= ${Math.floor(new Date(releasedAfter).getTime() / 1000)}`);
  }
  if (releasedBefore) {
    conditions.push(`first_release_date <= ${Math.floor(new Date(releasedBefore).getTime() / 1000)}`);
  }

  conditions.push('aggregated_rating != null');
  conditions.push(`game_type = (${IGDB_MAIN_GAME_TYPES.join(',')})`);

  const where = conditions.length ? `where ${conditions.join(' & ')};` : '';
  const query = `
    fields name, cover.url, first_release_date, aggregated_rating, aggregated_rating_count, genres.name, themes.name, keywords.name;
    ${where}
    sort aggregated_rating desc;
    limit ${count};
  `;

  const results = await igdbFetch('/games', query);

  return results.map((g: any): GameResult => ({
    id: g.id,
    name: g.name,
    released: g.first_release_date
      ? new Date(g.first_release_date * 1000).toISOString().slice(0, 10)
      : '',
    rating: g.aggregated_rating ? Math.round(g.aggregated_rating) / 10 : 0,
    ratingCount: g.aggregated_rating_count ?? 0,
    genres: (g.genres ?? []).map((x: any) => x.name),
    tags: [
      ...(g.themes ?? []).map((x: any) => x.name),
      ...(g.keywords ?? []).slice(0, 3).map((x: any) => x.name),
    ],
    image: g.cover?.url ? `https:${g.cover.url.replace('t_thumb', 't_cover_big')}` : null,
    source: 'igdb',
  }));
}

// -------------------------------------------------------------------
// Game info search - for dev ground-truth comparison
// -------------------------------------------------------------------

import type { GameInfo } from '../../../shared/types.ts';

// IGDB game_type values: 0=main_game, 1=dlc, 2=expansion, 3=bundle, 4=standalone_expansion,
// 5=mod, 6=episode, 7=season, 8=remake, 9=remaster, 10=expanded_game, 11=port, 12=fork, 13=pack, 14=update
const IGDB_MAIN_GAME_TYPES = [0, 2, 4, 8, 9, 10, 11];

export async function searchGameInfo(name: string): Promise<GameInfo[]> {
  const query = `
    search "${name.replace(/"/g, '')}";
    fields name, cover.url, genres.id, genres.name, themes.id, themes.name, keywords.id, keywords.name;
    where game_type = (${IGDB_MAIN_GAME_TYPES.join(',')});
    limit 5;
  `;
  const results = await igdbFetch('/games', query);
  return results.map((g: any): GameInfo => ({
    id: g.id,
    name: g.name,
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
