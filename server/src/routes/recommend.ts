import { Router } from 'express';
import { getTopTracks, getPlaylistTracks, getAlbumTracks, getAlbumInfo } from '../services/spotify.ts';
import { getAudioFeatures, getAudioFeaturesInBatches } from '../services/reccobeats.ts';
import { buildTasteProfile } from '../services/tasteProfile.ts';
import { mapToRawgParams } from '../services/featureMap.ts';
import { searchGames as searchRawg, PLATFORMS } from '../services/rawg.ts';
import { searchGames as searchIgdb, selectedNames } from '../services/igdb.ts';
import middleware from '../middleware/index.ts';
import { RECCOBEATS_LIMIT, RECOMMENDATIONS_DEFAULT, RECOMMENDATIONS_UPPER_LIMIT } from '../types/index.ts';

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
import { ALL_SOURCES } from '../../../shared/types.ts';
import type { GameSource, GameResult, TrackSummary } from '../../../shared/types.ts';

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
        ? searchRawg({ genres, tags, platforms, releasedAfter, releasedBefore, pageSize: perSource })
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
        return b.popularityScore - a.popularityScore;
      });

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
    const message = status === 403 && err.spotifyPath?.includes('/playlists/')
      ? 'You can only analyze playlists you own or are a collaborator on — try one of your own playlists.'
      : (err as Error).message;
    res.status(status).json({ error: message });
  }
});

export default router;
