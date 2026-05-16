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
// Feature mapping — IGDB genre/theme IDs
// -------------------------------------------------------------------

type IdScorer = { id: number; score: (p: TasteProfile) => number };

const GENRE_SCORERS: IdScorer[] = [
  { id: 5,  score: p => p.energy * 1.2 + p.tempo * 0.8 },         // Shooter
  { id: 10, score: p => p.tempo * 1.5 + p.energy * 0.5 },         // Racing
  { id: 7,  score: p => p.danceability * 2.0 },                    // Music / Rhythm
  { id: 32, score: p => p.acousticness * 1.5 },                    // Indie
  { id: 31, score: p => p.valence * 0.5 + p.instrumentalness * 0.5 }, // Adventure
  { id: 25, score: p => p.energy * 1.5 + p.danceability * 0.5 },  // Hack and slash
  { id: 9,  score: p => (1 - p.energy) * 1.5 + (1 - p.tempo) * 0.5 },  // Puzzle
  { id: 15, score: p => (1 - p.energy) * 0.8 + (1 - p.tempo) * 1.2 },  // Strategy
  { id: 12, score: p => (1 - p.tempo) * 1.5 + (1 - p.energy) * 0.5 },  // RPG
  { id: 13, score: p => (1 - p.tempo) * 0.8 + (1 - p.danceability) * 0.8 }, // Simulator
];

const THEME_SCORERS: IdScorer[] = [
  { id: 1,  score: p => p.energy * 1.5 + p.tempo * 0.5 },         // Action
  { id: 19, score: p => (1 - p.valence) * 2.0 },                   // Horror
  { id: 20, score: p => (1 - p.valence) * 1.5 + p.energy * 0.3 }, // Thriller
  { id: 21, score: p => (1 - p.valence) * 0.8 + p.energy * 0.8 }, // Survival
  { id: 38, score: p => (1 - p.danceability) * 1.0 + p.instrumentalness * 0.5 }, // Open world
  { id: 40, score: p => p.danceability * 1.5 + p.valence * 1.0 },  // Party
];

function topIds(scorers: IdScorer[], profile: TasteProfile, n: number): number[] {
  return scorers
    .map(({ id, score }) => ({ id, score: score(profile) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map(e => e.id);
}

export function mapToIgdbParams(profile: TasteProfile) {
  return {
    genreIds: topIds(GENRE_SCORERS, profile, 2),
    themeIds: topIds(THEME_SCORERS, profile, 1),
  };
}

// -------------------------------------------------------------------
// Platform mapping — IGDB platform IDs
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
  platforms?: string[];   // slugs from IGDB_PLATFORMS
  releasedAfter?: string; // YYYY-MM-DD
  releasedBefore?: string;
  count?: number;
}

export async function searchGames(options: IgdbSearchOptions): Promise<GameResult[]> {
  const { profile, platforms = [], releasedAfter, releasedBefore, count = 10 } = options;
  const { genreIds, themeIds } = mapToIgdbParams(profile);

  const conditions: string[] = [];

  if (genreIds.length) conditions.push(`genres = (${genreIds.join(',')})`);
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

  // Only return games with a rating
  conditions.push('aggregated_rating != null');

  const where = conditions.length ? `where ${conditions.join(' & ')};` : '';
  const query = `
    fields name, cover.url, first_release_date, aggregated_rating, genres.name, themes.name;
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
    genres: (g.genres ?? []).map((x: any) => x.name),
    tags: (g.themes ?? []).map((x: any) => x.name),
    image: g.cover?.url ? `https:${g.cover.url.replace('t_thumb', 't_cover_big')}` : null,
    source: 'igdb',
  }));
}
