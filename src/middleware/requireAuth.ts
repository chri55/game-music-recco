import type {Request, Response, NextFunction} from 'express'

export default function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.accessToken) {
    return res.status(401).json({ error: 'Not authenticated - visit /auth/login first'});
  }
  next();
}
