import { Router } from 'express';
import middleware from '../middleware/index.ts';
import { getSearch } from '../services/spotify.ts';
import { searchGameInfo } from '../services/igdb.ts';

const router = Router();

router.get('/', ...middleware, async (req, res) => {
  try {
    const { term } = req.query;
    const types = (req.query.types as string).split(',');

    const result = await getSearch(req.session, {
      term: term as string,
      types: types as ('album' | 'artist')[],
    })
    return res.status(200).json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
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
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
