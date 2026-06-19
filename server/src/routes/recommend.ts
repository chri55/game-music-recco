import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { getTopTracks, getPlaylistTracks, getAlbumTracks, getAlbumInfo, getSavedAlbumIds, getFollowedArtistIds, searchArtistByName, searchAlbumByTitle } from '../services/spotify.ts';
import { getTopArtistsByTag, getTopAlbumsByTag } from '../services/lastfm.ts';
import { cacheWrap } from '../cache.ts';
import { getAudioFeatures, getAudioFeaturesInBatches } from '../services/reccobeats.ts';
import { buildTasteProfile } from '../services/tasteProfile.ts';
import { mapToRawgParams } from '../services/featureMap.ts';
import { searchGames as searchRawg, PLATFORMS } from '../services/rawg.ts';
import { searchGames as searchIgdb, selectedNames } from '../services/igdb.ts';
import { buildReverseMap } from '../services/reverseMap.ts';
import middleware from '../middleware/index.ts';
import { RECCOBEATS_LIMIT, RECOMMENDATIONS_DEFAULT, RECOMMENDATIONS_UPPER_LIMIT } from '../types/index.ts';
import { ALL_SOURCES } from '../../../shared/types.ts';
import type { GameSource, GameResult, TrackSummary, ArtistResult, AlbumResult, MusicRecommendResponse, RankedGame } from '../../../shared/types.ts';

// IMDb-style Bayesian weighted rating.
// m = confidence prior (treat every game as if it starts with m votes at the mean C).
// Normalizes raw ratings to 0–10 before applying.
const BAYES_PRIOR_VOTES = 50;
const BAYES_PRIOR_MEAN = 6.5; // assumed average quality on 0–10 scale

function countMatches(game: GameResult, matchSet: Set<string>): number {
  return [...game.themeTags, ...game.keywordTags].filter(t => matchSet.has(t.toLowerCase())).length;
}

function bayesianScore(rawRating: number, ratingCount: number, rawScale: 10 | 5): number {
  const rating = rawScale === 5 ? rawRating * 2 : rawRating; // normalize to 0–10
  const v = ratingCount;
  const m = BAYES_PRIOR_VOTES;
  return (rating * v + BAYES_PRIOR_MEAN * m) / (v + m);
}

function toTrackSummary(t: any, fallbackImage?: string | null): TrackSummary {
  return {
    id: t.id,
    name: t.name,
    artist: t.artists?.[0]?.name ?? '',
    image: t.album?.images?.[0]?.url ?? fallbackImage ?? null,
  }
}

const router = Router();

// GET /recommend/games
//   ?timeRange=medium_term        (short_term | medium_term | long_term)
//   &limit=50                     (max Spotify tracks to analyze)
//   &count=10                     (total game results across all sources)
//   &sources=rawg,igdb            (comma-separated, default all)
//   &platforms=pc,switch          (comma-separated; shared slug list)
//   &releasedAfter=2015-01-01
//   &releasedBefore=2024-12-31
router.get('/games', ...middleware, async (req, res) => {
  try {
    const timeRange = (req.query.timeRange as string) || 'medium_term';
    const limit = Math.min(parseInt(req.query.limit as string) || RECCOBEATS_LIMIT, RECCOBEATS_LIMIT);
    const count = Math.min(parseInt(req.query.count as string) || RECOMMENDATIONS_DEFAULT, RECOMMENDATIONS_UPPER_LIMIT);

    // Source validation
    const rawSources = req.query.sources as string | undefined;
    const sources: GameSource[] = rawSources
      ? (rawSources.split(',').map(s => s.trim()) as GameSource[])
      : [...ALL_SOURCES];
    const invalidSources = sources.filter(s => !ALL_SOURCES.includes(s));
    if (invalidSources.length) {
      return res.status(400).json({
        error: `Unknown source(s): ${invalidSources.join(', ')}`,
        validSources: ALL_SOURCES,
      });
    }
    if (sources.length === 0) {
      return res.status(400).json({ error: 'At least one source is required' });
    }

    // Platform validation
    const rawPlatforms = req.query.platforms as string | undefined;
    const platforms = rawPlatforms ? rawPlatforms.split(',').map(p => p.trim()) : [];
    const unknownPlatforms = platforms.filter(p => !(p.toLowerCase() in PLATFORMS));
    if (unknownPlatforms.length) {
      return res.status(400).json({
        error: `Unknown platform(s): ${unknownPlatforms.join(', ')}`,
        validPlatforms: Object.keys(PLATFORMS),
      });
    }

    // Date validation
    const releasedAfter = req.query.releasedAfter as string | undefined;
    let releasedBefore = req.query.releasedBefore as string | undefined;
    if (releasedBefore && !releasedAfter) {
      return res.status(400).json({ error: 'releasedAfter is required when releasedBefore is provided' });
    }
    if (releasedAfter && !releasedBefore) {
      releasedBefore = new Date().toISOString().slice(0, 10);
    }

    // Build taste profile - from a Spotify playlist/album or from the user's top tracks
    const spotifyType = req.query.spotifyType as 'playlist' | 'album' | undefined;
    const spotifyId = req.query.spotifyId as string | undefined;
    if (spotifyId && !/^[A-Za-z0-9]{22}$/.test(spotifyId)) {
      return res.status(400).json({ error: 'Invalid Spotify ID format' });
    }
    let audioFeatures: any[];
    let trackSummaries: TrackSummary[];

    const cacheKey = spotifyType && spotifyId
      ? `${spotifyType}:${spotifyId}`
      : `top:${timeRange}`;

    if (req.session.spotifyCache?.key === cacheKey) {
      audioFeatures = req.session.spotifyCache.audioFeatures;
      trackSummaries = req.session.spotifyCache.trackSummaries;
    } else {
      if (spotifyType && spotifyId) {
        const rawTracks = spotifyType === 'playlist'
          ? await getPlaylistTracks(req.session, spotifyId)
          : await getAlbumTracks(req.session, spotifyId);
        if (!rawTracks.length) {
          return res.status(404).json({ error: 'No tracks found in this playlist or album' });
        }
        audioFeatures = await getAudioFeaturesInBatches(rawTracks.map((t: any) => t.id));
        const albumImage = spotifyType === 'album'
          ? (await getAlbumInfo(req.session, spotifyId)).image
          : null;
        trackSummaries = rawTracks.map((t: any) => toTrackSummary(t, albumImage));
      } else {
        const topTracks = await getTopTracks(req.session, { limit, timeRange });
        if (!topTracks.length) {
          return res.status(404).json({ error: 'No top tracks found for this time range' });
        }
        audioFeatures = await getAudioFeatures(topTracks.map(t => t.id));
        trackSummaries = topTracks.map((t: any) => toTrackSummary(t));
      }
      req.session.spotifyCache = { key: cacheKey, audioFeatures, trackSummaries };
    }

    const profile = buildTasteProfile(audioFeatures);

    // Split count evenly across selected sources
    const perSource = Math.ceil(count / sources.length);

    // IGDB theme/keyword selections (shown in response summary)
    const { themes, keywords } = selectedNames(profile);

    // RAWG genre/tag params (internal use only — RAWG has its own taxonomy)
    const { genres, tags } = mapToRawgParams(profile);

    const queries = await Promise.allSettled([
      sources.includes('rawg')
        ? searchRawg({ genres, tags, platforms, releasedAfter, releasedBefore, pageSize: perSource, page: randomInt(1, 3) })
            .then(data => data.results.map((g: any): GameResult => {
              const ratingCount = g.ratings_count ?? 0;
              // Prefer Metacritic (0–100 critic score) when available; fall back to community rating (0–5)
              const hasMeta = g.metacritic != null;
              const rating = hasMeta ? g.metacritic / 10 : (g.rating ?? 0) * 2;  // normalize to 0–10
              const popScore = hasMeta
                ? bayesianScore(g.metacritic, 30, 10)    // ~30 critics is a typical Metacritic sample
                : bayesianScore(g.rating ?? 0, ratingCount, 5);
              return {
                id: g.id,
                name: g.name,
                released: g.released ?? '',
                rating,
                ratingCount,
                popularityScore: popScore,
                genres: g.genres.map((x: any) => x.name),
                themeTags: [],
                keywordTags: g.tags.slice(0, 5).map((x: any) => x.name),
                image: g.background_image,
                url: g.slug ? `https://rawg.io/games/${g.slug}` : null,
                source: 'rawg',
              };
            }))
        : Promise.resolve([]),
      sources.includes('igdb')
        ? searchIgdb({ profile, platforms, releasedAfter, releasedBefore, count: perSource })
        : Promise.resolve([]),
    ]);

    const matchSet = new Set([...themes, ...keywords].map(n => n.toLowerCase()));

    const games: GameResult[] = queries
      .flatMap(r => r.status === 'fulfilled' ? r.value : [])
      .sort((a, b) => {
        const matchDiff = countMatches(b, matchSet) - countMatches(a, matchSet);
        if (matchDiff !== 0) return matchDiff;
        return jitter(b.popularityScore) - jitter(a.popularityScore);
      })
      .slice(0, count);

    // Log any partial failures without killing the response
    queries.forEach((r, i) => {
      if (r.status === 'rejected') {
        console.error(`Source ${sources[i]} failed:`, r.reason);
      }
    });

    res.json({ profile, themes, keywords, games, tracks: trackSummaries.slice(0, 30) });
  } catch (err: any) {
    console.error(err);
    const status = err.spotifyStatus ?? 500;
    let errorMessage = 'An unexpected error occurred.';
    if (err.status === 403 && err.spotifyPath?.includes('/playlists/')) {
      errorMessage = 'You can only analyze playlists you own or are a collaborator on — try one of your own playlists.';
    }
    res.status(500).json({ error: errorMessage });
  }
});

// Shared helpers for music recommendation routes
// -------------------------------------------------------------------

function parseGames(raw: unknown): RankedGame[] | null {
  if (!raw || !Array.isArray(raw)) return null;
  return raw as RankedGame[];
}

function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function jitter(score: number, factor = 0.10): number {
  return score * (1 + (Math.random() * 2 - 1) * factor);
}


const LASTFM_PER_TAG     = 1;     // 1 artist + 1 album picked per tag → 4 tags × 1 = 4 each (8 Spotify calls total)
const LASTFM_TTL         = 86400; // 24 h — Last.fm popularity rankings are very stable
const SPOTIFY_SEARCH_TTL = 86400; // 24 h — artist/album identity doesn't change

// 1 music recommendation per minute per session in production.
// Spotify's search API rate-limits aggressively; each recommendation makes 8 calls.
const musicRateLimit = rateLimit({
  windowMs: 60_000,
  max: process.env.NODE_ENV === 'production' ? 1 : 100,
  keyGenerator: (req) => (req.session as any)?.id ?? ipKeyGenerator(req),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Please wait a moment before requesting another recommendation.' },
});

// Extract an artist's Romanized name from a Last.fm URL.
// Last.fm URLs use the canonical (often Romanized) name in the path:
//   https://www.last.fm/music/Aram+Khachaturian  →  "Aram Khachaturian"
// Used as a Spotify-search fallback when the native-script name yields no results.
function nameFromLastfmUrl(url: string): string | null {
  try {
    const segment = new URL(url).pathname.split('/')[2]; // e.g. "Aram+Khachaturian"
    if (!segment) return null;
    return decodeURIComponent(segment.replace(/\+/g, ' '));
  } catch {
    return null;
  }
}

// Pick n random items from an array without mutating it
function pickRandom<T>(arr: T[], n: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

// POST /recommend/music
// body: { games: RankedGame[], yearFrom?, yearTo? }
// Pipeline:
//   1. Map game keywords → top 4 Last.fm tags via keyword-lastfm-map.json
//   2. Fetch 1 artist + 1 album per tag from Last.fm (4 each, all parallel, cached 24 h)
//   3. Search Spotify for each by name (4 + 4 = 8 parallel calls, cached 24 h)
//   4. Filter out already-followed artists / saved albums
//   5. Return artists + albums
router.post('/music', musicRateLimit, ...middleware, async (req, res) => {
  try {
    const games = parseGames(req.body.games);
    if (!games || games.length === 0) {
      return res.status(400).json({ error: 'games is required (non-empty array)' });
    }

    const yearFrom = req.body.yearFrom as number | undefined;
    const yearTo   = req.body.yearTo   as number | undefined;
    const year = yearFrom && yearTo && yearFrom !== yearTo
      ? `${yearFrom}-${yearTo}`
      : yearFrom ? String(yearFrom) : undefined;

    // Step 1 — derive top 4 Last.fm tags from game keywords
    const { lastfmTags, matchedTags } = buildReverseMap(games);
    const top4Tags = lastfmTags.slice(0, 4);
    console.log('[/recommend/music] top Last.fm tags:', top4Tags, '| matched keywords:', matchedTags.slice(0, 6), '| year:', year ?? 'any');

    // Step 2 — fetch 50 artists + 50 albums per tag from Last.fm (cached 24 h),
    //           then randomly pick LASTFM_PER_TAG from each for variety on every request
    const [lastfmArtistBatches, lastfmAlbumBatches] = await Promise.all([
      Promise.all(top4Tags.map(tag =>
        cacheWrap(`lastfm:tag-artists:${tag}`, LASTFM_TTL, () => getTopArtistsByTag(tag))
      )),
      Promise.all(top4Tags.map(tag =>
        cacheWrap(`lastfm:tag-albums:${tag}`, LASTFM_TTL, () => getTopAlbumsByTag(tag))
      )),
    ]);

    // Randomly pick per tag, then flatten + deduplicate by name
    const seenArtists = new Set<string>();
    const rawLastfmArtists = lastfmArtistBatches.flatMap((batch, i) =>
      pickRandom(batch, LASTFM_PER_TAG)
        .filter(a => { const k = a.name.toLowerCase(); if (seenArtists.has(k)) return false; seenArtists.add(k); return true; })
        .map(a => ({ ...a, _matchedTag: top4Tags[i] }))
    );

    const seenAlbums = new Set<string>();
    const rawLastfmAlbums = lastfmAlbumBatches.flatMap((batch, i) =>
      pickRandom(batch, LASTFM_PER_TAG)
        .filter(a => { const k = `${a.name}::${a.artist}`.toLowerCase(); if (seenAlbums.has(k)) return false; seenAlbums.add(k); return true; })
        .map(a => ({ ...a, _matchedTag: top4Tags[i] }))
    );

    console.log('[/recommend/music] Last.fm picks — artists:', rawLastfmArtists.map(a => `${a.name} [${a._matchedTag}]`));
    console.log('[/recommend/music] Last.fm picks — albums:', rawLastfmAlbums.map(a => `${a.name} by ${a.artist} [${a._matchedTag}]`));

    // Step 3 — search Spotify for each (12 parallel calls)
    const albumCacheKeySuffix = year ? `:${year}` : '';
    const [spotifyArtistResults, spotifyAlbumResults, followedIds, savedAlbumIds] = await Promise.all([
      Promise.all(rawLastfmArtists.map(a =>
        cacheWrap(`spotify:artist-search:${a.name.toLowerCase()}`, SPOTIFY_SEARCH_TTL, async () => {
          const result = await searchArtistByName(req.session, a.name);
          if (result) return result;
          // Fallback: Last.fm URLs contain the Romanized name (e.g. "Aram+Khachaturian")
          // even when the display name is in native script. Try that if the first search missed.
          const romanized = nameFromLastfmUrl(a.url);
          if (romanized && romanized.toLowerCase() !== a.name.toLowerCase()) {
            console.log(`[/recommend/music] Retrying artist search with romanized name: "${romanized}" (was "${a.name}")`);
            return searchArtistByName(req.session, romanized);
          }
          return null;
        }).then(r => r ? { ...r, _matchedTag: a._matchedTag } : null)
      )),
      Promise.all(rawLastfmAlbums.map(a =>
        cacheWrap(`spotify:album-search:${a.name.toLowerCase()}::${a.artist.toLowerCase()}${albumCacheKeySuffix}`, SPOTIFY_SEARCH_TTL, () =>
          searchAlbumByTitle(req.session, a.name, a.artist, year)
        ).then(r => r ? { ...r, _matchedTag: a._matchedTag } : null)
      )),
      getFollowedArtistIds(req.session),
      getSavedAlbumIds(req.session),
    ]);

    // Step 4 — filter + shape
    const artists: ArtistResult[] = spotifyArtistResults
      .filter((a): a is NonNullable<typeof a> => a !== null && !followedIds.has(a.id))
      .map((a): ArtistResult => ({
        id: a.id,
        name: a.name,
        image: a.images?.[0]?.url ?? null,
        genres: a.genres ?? [],
        url: a.external_urls?.spotify ?? '',
        matchedGenre: a._matchedTag ?? '',
      }));

    const albums: AlbumResult[] = spotifyAlbumResults
      .filter((a): a is NonNullable<typeof a> => a !== null && !savedAlbumIds.has(a.id))
      .map((a): AlbumResult => ({
        id: a.id,
        name: a.name,
        artist: (a.artists ?? []).map((x: any) => x.name).join(', '),
        artistUrl: a.artists?.[0]?.external_urls?.spotify ?? null,
        image: a.images?.[0]?.url ?? null,
        releaseDate: a.release_date ?? '',
        url: a.external_urls?.spotify ?? '',
        matchedGenre: a._matchedTag ?? '',
        totalTracks: a.total_tracks ?? undefined,
      }));

    console.log(`[/recommend/music] ${artists.length} artists, ${albums.length} albums`);
    res.json({ genreSeeds: top4Tags, matchedTags: matchedTags.slice(0, 8), artists, albums } satisfies MusicRecommendResponse);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'An unexpected error occurred' });
  }
});

export default router;
