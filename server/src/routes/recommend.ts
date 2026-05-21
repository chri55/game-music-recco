import { Router } from 'express';
import { getTopTracks, getPlaylistTracks, getAlbumTracks, getAlbumInfo, getSavedAlbumIds, getFollowedArtistIds, searchByGenre, searchAlbumsByArtist } from '../services/spotify.ts';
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

const ARTISTS_PER_GENRE = 5;   // per genre search; 3 genres × 5 = up to 15 before dedup
const ALBUMS_PER_ARTIST = 5;
const GENRE_ARTIST_TTL = parseInt(process.env.GENRE_ARTIST_TTL_SEC ?? '900'); // default 15 min
const ARTIST_ALBUMS_TTL = 86400; // 24 h — album catalogues are stable

// POST /recommend/music
// body: { games: RankedGame[] }
// 1. Tallies keyword/theme/genre frequency across all games (equal weight per game).
// 2. Derives top 3 genre seeds from that frequency map.
// 3. Searches Spotify for ~10 artists, one genre search per seed.
// 4. For each artist fetches 5 albums by artist name (cached 24 h per artist).
// 5. Returns artists + albums.
router.post('/music', ...middleware, async (req, res) => {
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

    const { genreSeeds, matchedTags } = buildReverseMap(games);
    const top3Genres = [...new Set(genreSeeds)].slice(0, 3);
    console.log('[/recommend/music] top genres:', top3Genres, '| matched tags:', matchedTags.slice(0, 6), '| year:', year ?? 'any');

    // Step 3 — parallel artist searches, one per genre; cached briefly for variety
    const artistBatches = await Promise.all(
      top3Genres.map(genre =>
        cacheWrap(`spotify:genre-artists:${genre}`, GENRE_ARTIST_TTL, async () => {
          try {
            const { artists } = await searchByGenre(req.session, [genre], ARTISTS_PER_GENRE, randomInt(0, 100), []);
            return artists;
          } catch (err) {
            console.error(`[/recommend/music] genre artist search failed for "${genre}":`, err);
            return [] as any[];
          }
        })
      )
    );

    // Deduplicate + exclude already-followed artists
    const followedIds = await getFollowedArtistIds(req.session);
    const seen = new Set<string>();
    const rawArtists = shuffle(
      artistBatches
        .flatMap((batch, i) => batch.map((a: any) => ({ ...a, _matchedGenre: top3Genres[i] })))
        .filter((a: any) => {
          if (seen.has(a.id) || followedIds.has(a.id)) return false;
          seen.add(a.id);
          return true;
        })
    );

    // Step 4 — fetch albums per artist in parallel; year-filtered and cached per artist+year
    const savedAlbumIds = await getSavedAlbumIds(req.session);
    const albumCacheKeySuffix = year ? `:${year}` : '';

    const albumBatches = await Promise.all(
      rawArtists.map((artist: any) =>
        cacheWrap(`spotify:artist-albums:${artist.id}${albumCacheKeySuffix}`, ARTIST_ALBUMS_TTL, () =>
          searchAlbumsByArtist(req.session, artist.name, ALBUMS_PER_ARTIST, year)
        )
      )
    );

    const artists: ArtistResult[] = rawArtists.map((a: any): ArtistResult => ({
      id: a.id,
      name: a.name,
      image: a.images?.[0]?.url ?? null,
      genres: a.genres ?? [],
      url: a.external_urls?.spotify ?? '',
      matchedGenre: a._matchedGenre ?? '',
    }));

    const albums: AlbumResult[] = albumBatches
      .flatMap((batch: any[], i: number) =>
        batch
          .filter((a: any) => !savedAlbumIds.has(a.id))
          .map((a: any): AlbumResult => ({
            id: a.id,
            name: a.name,
            artist: (a.artists ?? []).map((x: any) => x.name).join(', '),
            artistUrl: a.artists?.[0]?.external_urls?.spotify ?? null,
            image: a.images?.[0]?.url ?? null,
            releaseDate: a.release_date ?? '',
            url: a.external_urls?.spotify ?? '',
            matchedGenre: rawArtists[i]?._matchedGenre ?? '',
            totalTracks: a.total_tracks ?? undefined,
          }))
      );

    console.log(`[/recommend/music] ${artists.length} artists, ${albums.length} albums`);
    res.json({ genreSeeds: top3Genres, matchedTags: matchedTags.slice(0, 8), artists, albums } satisfies MusicRecommendResponse);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'An unexpected error occurred' });
  }
});

export default router;
