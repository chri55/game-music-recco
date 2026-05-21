import { config } from 'dotenv';
config({ path: new URL('../../.env', import.meta.url).pathname });
import express, { type Request, type Response, type NextFunction } from 'express';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';
import session from 'express-session';
import { RedisStore } from 'connect-redis';
import { connectRedis, redisClient } from './redis.ts';
import * as routes from './routes/index.ts';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';

// validate secrets before anything else
const secret = process.env.SESSION_SECRET;
if (!secret || secret.length < 32) throw new Error('SESSION_SECRET must be >= 32 chars');
if (process.env.NODE_ENV === 'production' && !process.env.FRONTEND_URL) {
  throw new Error('FRONTEND_URL is required in production');
}

await connectRedis();

const app = express();
const PORT = process.env.PORT || 3000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: [
        "'self'",
        "data:",
        "*.scdn.co",          // Spotify artist/album art
        "*.spotifycdn.com",   // Spotify CDN
        "images.igdb.com",    // IGDB game covers
        "media.rawg.io",      // RAWG game covers
      ],
      connectSrc: ["'self'"],
    },
  },
}));
app.use(cors({
  origin: FRONTEND_URL,
  credentials: true,
}));
app.use(express.json({
  limit: '50kb',
}));
app.use(session({
  secret: process.env.SESSION_SECRET as string,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV == 'production',
    sameSite: 'strict',
    httpOnly: true,
  },
  store: new RedisStore({ client: redisClient }),
}));

app.set('trust proxy', process.env.NODE_ENV === 'production' ? 1 : false);
app.use('/api/', rateLimit({
  windowMs: 60_000,
  max: 60,
}));
app.use('/api/v1/auth', routes.auth);
app.use('/api/v1/profile', routes.profile);
app.use('/api/v1/search', routes.search);
app.use('/api/v1/recommend', routes.recommend);
if (process.env.NODE_ENV !== 'production') {
  app.use('/api/v1/dev', routes.dev);
}

app.get('/api/v1/health', (req, res) => {
  res.json({ status: 'ok', authed: !!req.session.accessToken });
});

if (process.env.NODE_ENV === 'production') {
  const __dir = dirname(fileURLToPath(import.meta.url));
  const clientDist = join(__dir, '../../client/dist');
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => res.sendFile(join(clientDist, 'index.html')));
}

// Must be registered after all routes — four-argument signature is required by Express
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[unhandled error]', err);
  res.status(err.status ?? 500).json({ error: 'An unexpected error occurred' });
});

app.listen(PORT, () => {
  console.log(`Server running at http://127.0.0.1:${PORT}`);
  console.log(`Start auth at http://127.0.0.1:${PORT}/api/v1/auth/login`);
});
