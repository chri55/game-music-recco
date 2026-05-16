import { config } from 'dotenv';
config({ path: new URL('../../.env', import.meta.url).pathname });
import express from 'express';
import cors from 'cors';
import session from 'express-session';
import SessionFileStore from 'session-file-store';
import * as routes from './routes/index.ts';

const app = express();
const PORT = process.env.PORT || 3000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const FileStore = SessionFileStore(session);

app.use(cors({
  origin: FRONTEND_URL,
  credentials: true,
}));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET as string,
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, sameSite: 'lax' },
  store: new FileStore({ path: '.sessions', ttl: 86400 }),
}));

app.use('/api/v1/auth', routes.auth);
app.use('/api/v1/profile', routes.profile);
app.use('/api/v1/search', routes.search);
app.use('/api/v1/recommend', routes.recommend);
app.use('/api/v1/dev', routes.dev);

app.get('/api/v1/health', (req, res) => {
  res.json({ status: 'ok', authed: !!req.session.accessToken });
});

app.listen(PORT, () => {
  console.log(`Server running at http://127.0.0.1:${PORT}`);
  console.log(`Start auth at http://127.0.0.1:${PORT}/api/v1/auth/login`);
});
