const RAWG_API = 'https://api.rawg.io/api';

async function rawgFetch(path: string, params: Record<string, string> = {}) {
  const url = new URL(`${RAWG_API}${path}`);
  url.searchParams.set('key', process.env.RAWG_API_KEY as string);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url.toString());
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`RAWG API error ${res.status}: ${err?.detail ?? path}`);
  }
  return res.json();
}

// -------------------------------------------------------------------
// Paginated list utilities
// -------------------------------------------------------------------

export interface RawgCategory {
  id: number;
  name: string;
  slug: string;
  games_count: number;
}

// Follows RAWG's `next` URLs until exhausted or maxResults is reached.
// The first URL is built by rawgFetch so the API key is already embedded
// in subsequent `next` links returned by the API.
async function fetchAllPages<T>(path: string, params: Record<string, string>, maxResults: number): Promise<T[]> {
  const all: T[] = [];
  // Kick off with rawgFetch so the key is set; after that follow RAWG's own `next` URLs
  let data = await rawgFetch(path, { ...params, page_size: '40' });
  all.push(...data.results);

  let page = 1;
  while (data.next && all.length < maxResults) {
    page ++;
    const res = await rawgFetch(data.next as string, {
      ...params,
      page_size: '40',
      page: String(page),
    });
    if (!res.ok) throw new Error(`RAWG pagination error ${res.status}`);
    data = await res.json();
    all.push(...data.results);
  }

  return all.slice(0, maxResults);
}

const cache: { genres: RawgCategory[] | null; tags: RawgCategory[] | null } = {
  genres: null,
  tags: null,
};

export function clearCache() {
  cache.genres = null;
  cache.tags = null;
}

// Genres: only 19 exist in RAWG - always fetch all of them.
export async function getAllGenres(): Promise<RawgCategory[]> {
  if (!cache.genres) {
    cache.genres = await fetchAllPages<RawgCategory>('/genres', {}, Infinity);
  }
  return cache.genres;
}

// Tags: 9700+ exist - default cap is 500 (top by games_count, which is RAWG's default order).
// Pass a higher maxResults if you need more coverage.
export async function getAllTags(maxResults = 500): Promise<RawgCategory[]> {
  if (!cache.tags) {
    cache.tags = await fetchAllPages<RawgCategory>('/tags', {}, maxResults);
  }
  return cache.tags;
}

// -------------------------------------------------------------------
// Game search
// -------------------------------------------------------------------

// Friendly platform slug → RAWG platform ID
export const PLATFORMS: Record<string, number> = {
  // PC / Mac / Linux
  pc: 4,
  macos: 5,
  linux: 6,
  'classic-mac': 55,
  'apple-ii': 41,
  // Mobile
  ios: 3,
  android: 21,
  // PlayStation
  ps5: 187,
  ps4: 18,
  ps3: 16,
  ps2: 15,
  ps1: 27,
  'ps-vita': 19,
  psp: 17,
  // Xbox
  'xbox-series': 186,
  'xbox-one': 1,
  'xbox-360': 14,
  xbox: 80,
  // Nintendo modern
  switch: 7,
  'wii-u': 10,
  wii: 11,
  gamecube: 105,
  // Nintendo handheld
  '3ds': 8,
  ds: 9,
  dsi: 13,
  gba: 24,
  gbc: 43,
  gameboy: 26,
  // Nintendo retro
  n64: 83,
  snes: 79,
  nes: 49,
  // Atari
  'atari-2600': 23,
  'atari-5200': 31,
  'atari-7800': 28,
  'atari-8bit': 25,
  'atari-st': 34,
  'atari-lynx': 46,
  'atari-flashback': 22,
  'atari-xegs': 50,
  // Other retro
  'commodore-amiga': 166,
};

export interface GameSearchOptions {
  genres: string[];
  tags: string[];
  excludeGenres?: string[];  // slugs to remove before querying
  excludeTags?: string[];    // slugs to remove before querying
  platforms?: string[];      // keys from PLATFORMS above
  releasedAfter?: string;    // YYYY-MM-DD
  releasedBefore?: string;   // YYYY-MM-DD
  pageSize?: number;
  page?: number;             // 1-indexed; varies results without changing ordering
}

export async function searchGames(options: GameSearchOptions) {
  const {
    genres,
    tags,
    excludeGenres = [],
    excludeTags = [],
    platforms = [],
    releasedAfter,
    releasedBefore,
    pageSize = 10,
    page = 1,
  } = options;

  const filteredGenres = genres.filter(g => !excludeGenres.includes(g));
  const filteredTags = tags.filter(t => !excludeTags.includes(t));

  const params: Record<string, string> = {
    ordering: '-rating',
    page_size: String(pageSize),
  };

  if (page > 1) params.page = String(page);
  if (filteredGenres.length) params.genres = filteredGenres.join(',');
  if (filteredTags.length) params.tags = filteredTags.join(',');

  const platformIds = platforms
    .map(p => PLATFORMS[p.toLowerCase()])
    .filter(Boolean);
  if (platformIds.length) params.platforms = platformIds.join(',');

  // RAWG expects "dates=YYYY-MM-DD,YYYY-MM-DD" - both sides required or results are empty
  if (releasedAfter && releasedBefore) params.dates = `${releasedAfter},${releasedBefore}`;

  return rawgFetch('/games', params);
}

// -------------------------------------------------------------------
// Game info search - for dev ground-truth comparison
// -------------------------------------------------------------------

import type { GameInfo } from '../../../shared/types.ts';

export async function searchGameInfo(name: string): Promise<GameInfo[]> {
  const data = await rawgFetch('/games', { search: name, page_size: '5' });
  return (data.results ?? []).map((g: any): GameInfo => ({
    id: g.id,
    name: g.name,
    cover: g.background_image ?? null,
    source: 'rawg',
    genres: (g.genres ?? []).map((x: any) => ({ name: x.name, slug: x.slug })),
    themes: [],
    keywords: (g.tags ?? []).slice(0, 20).map((x: any) => ({ name: x.name, slug: x.slug })),
  }));
}
