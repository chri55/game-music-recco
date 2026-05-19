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

// Step 1: redirect user to Spotify login
router.get('/login', (req, res) => {
  // Generate a random state value to prevent CSRF
  const state = crypto.randomBytes(16).toString('hex');
  req.session.oauthState = state;

  const params = new URLSearchParams({
    client_id: process.env.SPOTIFY_CLIENT_ID as string,
    response_type: 'code',
    redirect_uri: process.env.SPOTIFY_REDIRECT_URI as string,
    state,
    scope: SCOPES,
  });

  res.redirect(`${SPOTIFY_AUTH_URL}?${params}`);
});

// Step 2: Spotify redirects back here with a code
router.get('/callback', async (req, res) => {
  const { code, state, error } = req.query;

  if (error) {
    return res.status(400).json({ error: `Spotify auth error: ${error}` });
  }

  // Verify state to prevent CSRF attacks
  if (state !== req.session.oauthState) {
    return res.status(400).json({ error: 'State mismatch - possible CSRF attack' });
  }
  delete req.session.oauthState;

  // Exchange the code for access + refresh tokens
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: code as string,
    redirect_uri: process.env.SPOTIFY_REDIRECT_URI as string,
  });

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

  if (!tokenRes.ok) {
    const err = await tokenRes.json();
    return res.status(500).json({ error: 'Token exchange failed', details: err });
  }

  const { access_token, refresh_token, expires_in } = await tokenRes.json();

  // Store tokens server-side in the session (never send to client)
  req.session.accessToken = access_token;
  req.session.refreshToken = refresh_token;
  req.session.tokenExpiresAt = Date.now() + expires_in * 1000;

  res.redirect(process.env.FRONTEND_URL || 'http://localhost:5173');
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
