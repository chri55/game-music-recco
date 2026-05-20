import { Router } from 'express';
import middleware from '../middleware/index.ts';
import { getSearch } from '../services/spotify.ts';
import { searchGameInfo } from '../services/igdb.ts';

const router = Router();

router.get('/', ...middleware, async (req, res) => {
  try {
    const { term } = req.query;
    if (!term || typeof term !== 'string' || !term.trim()) {
      return res.status(400).json({ error: 'term param is required' });
    }
    const rawTypes = req.query.types;
    if (!rawTypes || typeof rawTypes !== 'string') {
      return res.status(400).json({ error: 'types param is required' });
    }
    const types = rawTypes.split(',').map(t => t.trim());
    if (!types.every(t => ['album', 'artist'].includes(t))) {
      return res.status(400).json({ error: 'types must be "album" and/or "artist"' });
    }

    const result = await getSearch(req.session, {
      term: term as string,
      types: types as ('album' | 'artist')[],
    })
    return res.status(200).json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'An unexpected error occurred' });
  }
});

// GET /search/game?q=Elden+Ring
// Returns IGDB game results including themes/genres/keywords for reverse mapping.
router.get('/game', ...middleware, async (req, res) => {
  try {
    const q = req.query.q as string;
    if (!q?.trim()) return res.status(400).json({ error: 'q param is required' });
    const results = await searchGameInfo(q.trim());
    res.json(results);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'An unexpected error occurred' });
  }
});

export default router;
