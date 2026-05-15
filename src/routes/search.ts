import { Router } from 'express';
import middleware from '../middleware/index.ts';
import { getSearch } from '../services/spotify.ts';

const router = Router();

router.get('/', ...middleware, async (req, res) => {
  try {
    const { term } = req.query;
    const types = (req.query.types as string).split(',');

    const result = await getSearch(req.session, {
      term: term as string,
      types: types as ('album' | 'artist')[],
    })
    console.log({result});
    return res.status(200).json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
})

export default router;
