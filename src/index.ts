import 'dotenv/config';
import express from 'express';
import session from 'express-session';
import SessionFileStore from 'session-file-store';
import * as routes from './routes/index.ts';

const app = express();
const PORT = process.env.PORT || 3000;
const FileStore = SessionFileStore(session);

app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET as string,
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false }, // set to true in production with HTTPS
  store: new FileStore({ path: '.sessions', ttl: 86400 }),
}));

app.use('/auth', routes.auth);
app.use('/profile', routes.profile);
app.use('/search', routes.search);
app.use('/recommend', routes.recommend);

// Basic health check
app.get('/', (req, res) => {
  res.json({ status: 'ok', authed: !!req.session.accessToken });
});

app.listen(PORT, () => {
  console.log(`Server running at http://127.0.0.1:${PORT}`);
  console.log(`Start auth at http://127.0.0.1:${PORT}/auth/login`);
});
