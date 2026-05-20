import { Router } from 'express';
import crypto from 'crypto';

const router = Router();

const SPOTIFY_AUTH_URL = 'https://accounts.spotify.com/authorize';
const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';

const SCOPES = [
  'user-top-read',
  'user-read-recently-played',
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-library-read',
  'user-follow-read',
  'user-read-private',
].join(' ');

const STATE_TTL_MS = 5 * 60 * 1000; // 5 mins

// Generate state signature using HMAC
function generateState(secret: string): string {
  const nonce = crypto.randomBytes(16).toString('hex');
  const timeStamp = Date.now().toString();
  const payload = `${nonce}.${timeStamp}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

// Verify state signature upon return
function verifyState(state: string, secret: string): boolean {
  const parts = state.split('.');
  if (parts.length !== 3) return false;
  const [nonce, timeStamp, sig] = parts;
  const payload = `${nonce}.${timeStamp}`;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const valid = crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'));
  const fresh = Date.now() - parseInt(timeStamp) < STATE_TTL_MS;
  return fresh && valid;
}

// Step 1: redirect user to Spotify login
router.get('/login', (req, res) => {
  const state = generateState(process.env.SESSION_SECRET!)

  const params = new URLSearchParams({
    client_id: process.env.SPOTIFY_CLIENT_ID as string,
    response_type: 'code',
    redirect_uri: process.env.SPOTIFY_REDIRECT_URI as string,
    state,
    scope: SCOPES,
  });

  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  req.session.codeVerifier = codeVerifier;

  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');

  params.append('code_challenge_method', 'S256');
  params.append('code_challenge', codeChallenge);

  res.redirect(`${SPOTIFY_AUTH_URL}?${params}`);
});

// Step 2: Spotify redirects back here with a code
router.get('/callback', async (req, res) => {
  const { code, state, error } = req.query;

  if (error) {
    console.error('Spotify auth error:', error);
    return res.status(400).json({ error: 'Authentication failed' });
  }

  if (!state || !verifyState(state as string, process.env.SESSION_SECRET!)) {
    return res.status(400).json({ error: 'State mismatch - possible CSRF attack' });
  }

  // Exchange the code for access + refresh tokens
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: code as string,
    redirect_uri: process.env.SPOTIFY_REDIRECT_URI as string,
  });

  // Pull verifier back out of session
  body.append('code_verifier', req.session.codeVerifier!);

  const credentials = Buffer.from(
    `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
  ).toString('base64');

  const tokenRes = await fetch(SPOTIFY_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  // Do not send error details to frontend
  if (!tokenRes.ok) {
    console.error('Spotify token exchange failed:', await tokenRes.text());
    return res.status(500).json({ error: 'Token exchange failed' });
  }

  const { access_token, refresh_token, expires_in } = await tokenRes.json();

  const sessionData = {
    accessToken: access_token,
    refreshToken: refresh_token,
    tokenExpiresAt: Date.now() + expires_in * 1000
  };
  // Regenerate session once authenticated
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: 'Session error' });
    Object.assign(req.session, sessionData);
    req.session.save(() => res.redirect(process.env.FRONTEND_URL || 'http://localhost:5173'));
  });
});

// Refresh the access token using the refresh token
router.get('/refresh', async (req, res) => {
  if (!req.session.refreshToken) {
    return res.status(401).json({ error: 'No refresh token - please log in again' });
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: req.session.refreshToken,
  });

  const credentials = Buffer.from(
    `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
  ).toString('base64');

  const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  const { access_token, expires_in } = await tokenRes.json();
  req.session.accessToken = access_token;
  req.session.tokenExpiresAt = Date.now() + expires_in * 1000;

  res.json({ ok: true });
});

router.get('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

export default router;
