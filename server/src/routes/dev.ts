import { Router } from 'express';
import { getTopTracks, getPlaylistTracks, getAlbumTracks, searchSpotify, searchByGenre } from '../services/spotify.ts';
import { buildReverseMap } from '../services/reverseMap.ts';
import type { RankedGame } from '../../../shared/types.ts';
import { getAudioFeatures, getAudioFeaturesInBatches } from '../services/reccobeats.ts';
import { buildTasteProfile, describeProfile } from '../services/tasteProfile.ts';
import { allIgdbScores, mapToIgdbParams, searchKeywords, searchGameInfo as searchIgdbGameInfo } from '../services/igdb.ts';
import { searchGameInfo as searchRawgGameInfo } from '../services/rawg.ts';
import middleware from '../middleware/index.ts';
import { RECCOBEATS_LIMIT } from '../types/index.ts';
import type { DevAnalysisResponse, DevScoreResponse } from '../../../shared/types.ts';

const router = Router();

// GET /dev/analyze?spotifyType=playlist&spotifyId=... OR ?timeRange=...
// Returns full taste profile + all genre/theme/keyword scorer rankings.
// Useful for tuning scorer weights - paste a game's OST and see what ranks.
router.get('/analyze', ...middleware, async (req, res) => {
  try {
    const spotifyType = req.query.spotifyType as 'playlist' | 'album' | undefined;
    const spotifyId = req.query.spotifyId as string | undefined;
    const timeRange = (req.query.timeRange as string) || 'medium_term';

    if (spotifyId && !/^[A-Za-z0-9]{22}$/.test(spotifyId)) {
      return res.status(400).json({ error: 'Invalid Spotify ID format' });
    }

    let audioFeatures: any[];

    if (spotifyType && spotifyId) {
      const tracks = spotifyType === 'playlist'
        ? await getPlaylistTracks(req.session, spotifyId)
        : await getAlbumTracks(req.session, spotifyId);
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
    const { themeIds, keywordIds } = mapToIgdbParams(profile);

    const response: DevAnalysisResponse = {
      profile,
      description,
      genreScores,
      themeScores,
      keywordScores,
      selectedGenreIds: [],
      selectedThemeIds: themeIds,
      selectedKeywordIds: keywordIds,
    };

    res.json(response);
  } catch (err: any) {
    console.error(err);
    const status = err.spotifyStatus ?? 500;
    const message = status === 403 && err.spotifyPath?.includes('/playlists/')
      ? 'You can only analyze playlists you own or are a collaborator on — try one of your own playlists.'
      : (err as Error).message;
    res.status(status).json({ error: message });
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
  } catch (err: any) {
    console.error(err);
    res.status(err.spotifyStatus ?? 500).json({ error: (err as Error).message });
  }
});

// GET /dev/spotify-search?q=persona+3
// Searches Spotify for playlists and albums matching a game name OST query.
router.get('/spotify-search', ...middleware, async (req, res) => {
  const q = req.query.q as string;
  if (!q) return res.status(400).json({ error: 'q param required' });
  try {
    const results = await searchSpotify(req.session, q);
    res.json(results);
  } catch (err: any) {
    console.error(err);
    res.status(err.spotifyStatus ?? 500).json({ error: (err as Error).message });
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
  } catch (err: any) {
    console.error(err);
    res.status(err.spotifyStatus ?? 500).json({ error: (err as Error).message });
  }
});

// GET /dev/score?energy=0.7&valence=0.5&...
// Pure computation — accepts any TasteProfile values as query params and returns scorer rankings.
// Used by the tuning tool to show live updates as sliders change.
router.get('/score', ...middleware, (req, res) => {
  function qf(key: string, fallback = 0.5) {
    const v = parseFloat(req.query[key] as string)
    return isNaN(v) ? fallback : Math.min(1, Math.max(0, v))
  }
  const profile = {
    energy: qf('energy'), valence: qf('valence'), danceability: qf('danceability'),
    acousticness: qf('acousticness'), instrumentalness: qf('instrumentalness'),
    tempo: qf('tempo'), liveness: qf('liveness'), speechiness: qf('speechiness'),
    mode: qf('mode'), loudness: qf('loudness'),
    energyStd: qf('energyStd', 0.15), valenceStd: qf('valenceStd', 0.15),
    tempoStd: qf('tempoStd', 0.1), danceabilityStd: qf('danceabilityStd', 0.15),
    instrumentalnessStd: qf('instrumentalnessStd', 0.15),
    tempoRaw: 120, loudnessRaw: -10, trackCount: 0, key: 0,
  }
  const { genreScores, themeScores, keywordScores } = allIgdbScores(profile)
  const { themeIds, keywordIds } = mapToIgdbParams(profile)
  const response: DevScoreResponse = {
    genreScores, themeScores, keywordScores,
    selectedGenreIds: [],
    selectedThemeIds: themeIds,
    selectedKeywordIds: keywordIds,
  }
  res.json(response)
});

// GET /dev/genre-search?genre=doom+metal&type=artist|album
// Fires a single Spotify genre search and returns the raw response.
// Use this to verify whether a genre string actually returns results.
router.get('/genre-search', ...middleware, async (req, res) => {
  const genre = req.query.genre as string;
  const type = (req.query.type as string) === 'album' ? 'album' : 'artist';
  if (!genre) return res.status(400).json({ error: 'genre param required' });
  try {
    const results = await searchByGenre(req.session, genre, 10);
    const items = type === 'artist' ? results.artists : results.albums;
    res.json({
      genre,
      type,
      count: items.length,
      items: items.map((x: any) => ({
        id: x.id,
        name: x.name,
        genres: x.genres,
        artist: x.artists?.[0]?.name,
      })),
    });
  } catch (err: any) {
    console.error(err);
    res.status(err.spotifyStatus ?? 500).json({ error: (err as Error).message });
  }
});

// POST /dev/music-seeds
// body: { games: RankedGame[] }
// Returns the genre seeds and audio target the reverse mapper derives from a game list.
// Use this to verify what would be sent to Spotify before actually searching.
router.post('/music-seeds', ...middleware, (req, res) => {
  const games = req.body.games as RankedGame[];
  if (!games || !Array.isArray(games) || games.length === 0) {
    return res.status(400).json({ error: 'games array required' });
  }
  const result = buildReverseMap(games);
  res.json(result);
});

export default router;
