import { Router } from 'express';
import { getTopTracks, getPlaylistTracks, getAlbumTracks, parseSpotifyUrl } from '../services/spotify.ts';
import { getAudioFeatures, getAudioFeaturesInBatches } from '../services/reccobeats.ts';
import { buildTasteProfile, describeProfile } from '../services/tasteProfile.ts';
import { allIgdbScores, mapToIgdbParams, searchKeywords, searchGameInfo as searchIgdbGameInfo } from '../services/igdb.ts';
import { searchGameInfo as searchRawgGameInfo } from '../services/rawg.ts';
import middleware from '../middleware/index.ts';
import { RECCOBEATS_LIMIT } from '../types/index.ts';
import type { DevAnalysisResponse } from '../../../shared/types.ts';

const router = Router();

// GET /dev/analyze?playlistUrl=... OR ?timeRange=...
// Returns full taste profile + all genre/theme/keyword scorer rankings.
// Useful for tuning scorer weights - paste a game's OST and see what ranks.
router.get('/analyze', ...middleware, async (req, res) => {
  try {
    const rawPlaylistUrl = req.query.playlistUrl as string | undefined;
    const timeRange = (req.query.timeRange as string) || 'medium_term';
    let audioFeatures: any[];

    if (rawPlaylistUrl) {
      const parsed = parseSpotifyUrl(rawPlaylistUrl);
      if (!parsed) {
        return res.status(400).json({ error: 'Invalid Spotify playlist or album URL' });
      }
      const tracks = parsed.type === 'playlist'
        ? await getPlaylistTracks(req.session, parsed.id)
        : await getAlbumTracks(req.session, parsed.id);
      if (!tracks.length) {
        return res.status(404).json({ error: 'No tracks found in this playlist or album' });
      }
      audioFeatures = await getAudioFeaturesInBatches(tracks.map((t: any) => t.id));
    } else {
      const topTracks = await getTopTracks(req.session, { limit: RECCOBEATS_LIMIT, timeRange });
      if (!topTracks.length) {
        return res.status(404).json({ error: 'No top tracks found for this time range' });
      }
      audioFeatures = await getAudioFeatures(topTracks.map(t => t.id));
    }

    const profile = buildTasteProfile(audioFeatures);
    const description = describeProfile(profile);
    const { genreScores, themeScores, keywordScores } = allIgdbScores(profile);
    const { genreIds, themeIds, keywordIds } = mapToIgdbParams(profile);

    const response: DevAnalysisResponse = {
      profile,
      description,
      genreScores,
      themeScores,
      keywordScores,
      selectedGenreIds: genreIds,
      selectedThemeIds: themeIds,
      selectedKeywordIds: keywordIds,
    };

    res.json(response);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

// GET /dev/game?search=<name>&source=igdb|rawg
// Looks up a game's real genres/themes/keywords for ground-truth comparison.
router.get('/game', ...middleware, async (req, res) => {
  const search = req.query.search as string;
  const source = (req.query.source as string) || 'igdb';
  if (!search) return res.status(400).json({ error: 'search param required' });
  try {
    const results = source === 'rawg'
      ? await searchRawgGameInfo(search)
      : await searchIgdbGameInfo(search);
    res.json(results);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

// GET /dev/keywords?search=soulslike
// Searches IGDB for keyword IDs by name - use this to find IDs for KEYWORD_SCORERS.
router.get('/keywords', ...middleware, async (req, res) => {
  const term = req.query.search as string;
  if (!term) return res.status(400).json({ error: 'search param required' });
  try {
    const results = await searchKeywords(term);
    res.json(results);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
