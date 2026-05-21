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

// Generate state: nonce.timestamp.codeVerifier.sig
// codeVerifier is embedded so it survives the OAuth redirect without any cookie or session storage.
// All four segments are hex or base64url — none contain dots — so splitting is unambiguous.
function generateState(secret: string, codeVerifier: string): string {
  const nonce = crypto.randomBytes(16).toString('hex');
  const timestamp = Date.now().toString();
  const payload = `${nonce}.${timestamp}.${codeVerifier}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

// Verify signature + freshness and extract the embedded codeVerifier.
// Returns the verifier on success, null on any failure.
function verifyState(state: string, secret: string): string | null {
  const parts = state.split('.');
  if (parts.length !== 4) return null;
  const [nonce, timestamp, codeVerifier, sig] = parts;
  const payload = `${nonce}.${timestamp}.${codeVerifier}`;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  let valid = false;
  try {
    valid = crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'));
  } catch { return null; }
  const fresh = Date.now() - parseInt(timestamp) < STATE_TTL_MS;
  return valid && fresh ? codeVerifier : null;
}

// Step 1: redirect user to Spotify login
router.get('/login', (req, res) => {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

  // Verifier is embedded in the signed state — no session or cookie needed
  const state = generateState(process.env.SESSION_SECRET!, codeVerifier);

  const params = new URLSearchParams({
    client_id: process.env.SPOTIFY_CLIENT_ID as string,
    response_type: 'code',
    redirect_uri: process.env.SPOTIFY_REDIRECT_URI as string,
    state,
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
  });

  res.redirect(`${SPOTIFY_AUTH_URL}?${params}`);
});

// Step 2: Spotify redirects back here with a code
router.get('/callback', async (req, res) => {
  const { code, state, error } = req.query;

  if (error) {
    console.error('Spotify auth error:', error);
    return res.status(400).json({ error: 'Authentication failed' });
  }

  const codeVerifier = state ? verifyState(state as string, process.env.SESSION_SECRET!) : null;
  if (!codeVerifier) {
    return res.status(400).json({ error: 'State mismatch - possible CSRF attack' });
  }

  // Exchange the code for access + refresh tokens
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: code as string,
    redirect_uri: process.env.SPOTIFY_REDIRECT_URI as string,
    code_verifier: codeVerifier,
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

  // Tokens issued via PKCE — refresh using client_id only, no client_secret.
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: req.session.refreshToken,
    client_id: process.env.SPOTIFY_CLIENT_ID as string,
  });

  const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  const { access_token, expires_in } = await tokenRes.json();
  req.session.accessToken = access_token;
  req.session.tokenExpiresAt = Date.now() + expires_in * 1000;

  res.json({ ok: true });
});

router.post('/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) return res.status(500).json({ error: 'Logout failed' });
    res.json({ ok: true });
  });
});

export default router;
