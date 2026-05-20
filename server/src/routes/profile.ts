import { Router } from 'express';
import { getTopTracks, getMe } from '../services/spotify.ts';
import { getAudioFeatures } from '../services/reccobeats.ts';
import { buildTasteProfile, describeProfile } from '../services/tasteProfile.ts';
import middleware from '../middleware/index.ts';
import { RECCOBEATS_LIMIT } from '../types/index.ts';

const router = Router();

// GET /profile/taste
// Fetches top tracks + audio features and returns the computed taste vector
router.get('/taste', ...middleware, async (req, res) => {
  try {
    const timeRange = req.query.timeRange || 'medium_term'; // short_term | medium_term | long_term
    const limit = Math.min(parseInt(req.query.limit as string) || RECCOBEATS_LIMIT, RECCOBEATS_LIMIT);

    // 1. Fetch user info + top tracks in parallel
    const [me, topTracks] = await Promise.all([
      getMe(req.session),
      getTopTracks(req.session, { limit, timeRange: timeRange as string }),
    ]);

    if (!topTracks.length) {
      return res.status(404).json({ error: 'No top tracks found for this time range' });
    }

    // 2. Fetch audio features for all top tracks (max 100 per request)
    const trackIds = topTracks.map(t => t.id);
    const audioFeatures = await getAudioFeatures(trackIds);

    // 3. Average into a taste vector
    const profile = buildTasteProfile(audioFeatures);
    const description = describeProfile(profile);

    res.json({
      user: {
        id: me.id,
        name: me.display_name,
        image: me.images?.[0]?.url ?? null,
      },
      timeRange,
      tracksAnalyzed: profile.trackCount,
      profile,
      description,
      // Include the top 5 tracks for context / display
      topTracks: topTracks.slice(0, 5).map(t => ({
        id: t.id,
        name: t.name,
        artist: t.artists.map((a: any) => a.name).join(', '),
        album: t.album.name,
        image: t.album.images?.[1]?.url ?? null,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'An unexpected error occurred' });
  }
});

export default router;
