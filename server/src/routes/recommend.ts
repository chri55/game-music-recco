import { Router } from 'express';
import { getTopTracks } from '../services/spotify.ts';
import { getAudioFeatures } from '../services/reccobeats.ts';
import { buildTasteProfile } from '../services/tasteProfile.ts';
import { mapToRawgParams } from '../services/featureMap.ts';
import { searchGames, PLATFORMS } from '../services/rawg.ts';
import middleware from '../middleware/index.ts';
import { RECCOBEATS_LIMIT, RECOMMENDATIONS_DEFAULT, RECOMMENDATIONS_UPPER_LIMIT } from '../types/index.ts';

const router = Router();

// GET /recommend/games
//   ?timeRange=medium_term  (short_term | medium_term | long_term)
//   &limit=50               (max Spotify tracks to analyze)
//   &count=10               (number of game results)
//   &platforms=pc,switch    (comma-separated; see PLATFORMS map)
//   &releasedAfter=2015-01-01
//   &releasedBefore=2024-12-31
router.get('/games', ...middleware, async (req, res) => {
  try {
    const timeRange = (req.query.timeRange as string) || 'medium_term';
    const limit = Math.min(parseInt(req.query.limit as string) || RECCOBEATS_LIMIT, RECCOBEATS_LIMIT);
    const count = Math.min(parseInt(req.query.count as string) || RECOMMENDATIONS_DEFAULT, RECOMMENDATIONS_UPPER_LIMIT);

    const rawPlatforms = req.query.platforms as string | undefined;
    const platforms = rawPlatforms ? rawPlatforms.split(',').map(p => p.trim()) : [];
    const unknownPlatforms = platforms.filter(p => !(p.toLowerCase() in PLATFORMS));
    if (unknownPlatforms.length) {
      return res.status(400).json({
        error: `Unknown platform(s): ${unknownPlatforms.join(', ')}`,
        validPlatforms: Object.keys(PLATFORMS),
      });
    }

    const releasedAfter = req.query.releasedAfter as string | undefined;
    let releasedBefore = req.query.releasedBefore as string | undefined;

    if (releasedBefore && !releasedAfter) {
      return res.status(400).json({ error: 'releasedAfter is required when releasedBefore is provided' });
    }
    if (releasedAfter && !releasedBefore) {
      releasedBefore = new Date().toISOString().slice(0, 10);
    }

    const topTracks = await getTopTracks(req.session, { limit, timeRange });
    if (!topTracks.length) {
      return res.status(404).json({ error: 'No top tracks found for this time range' });
    }

    const audioFeatures = await getAudioFeatures(topTracks.map(t => t.id));
    const profile = buildTasteProfile(audioFeatures);
    const { genres, tags } = mapToRawgParams(profile);
    const rawgData = await searchGames({ genres, tags, platforms, releasedAfter, releasedBefore, pageSize: count });

    res.json({
      profile,
      genres,
      tags,
      games: rawgData.results.map((g: any) => ({
        id: g.id,
        name: g.name,
        released: g.released,
        rating: g.rating,
        genres: g.genres.map((x: any) => x.name),
        tags: g.tags.slice(0, 5).map((x: any) => x.name),
        image: g.background_image,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
