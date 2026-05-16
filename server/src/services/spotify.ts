import type { Session, SessionData } from 'express-session';
import { RECCOBEATS_LIMIT } from '../types';

type SpotifySession = Session & Partial<SessionData>;

const SPOTIFY_API = 'https://api.spotify.com/v1';

// Fetch wrapper that automatically refreshes an expired token
async function spotifyFetch(session: SpotifySession, path: string, options: RequestInit = {}) {
  // Refresh token if it's expired (with a 60s buffer)
  if (session.tokenExpiresAt && Date.now() > session.tokenExpiresAt - 60_000) {
    await refreshAccessToken(session);
  }

  const res = await fetch(`${SPOTIFY_API}${path}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${session.accessToken}`,
      ...(options.headers as Record<string, string>),
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`Spotify API error ${res.status}: ${err?.error?.message ?? path}`);
  }

  return res.json();
}



async function refreshAccessToken(session: SpotifySession) {
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: session.refreshToken ?? '',
  });

  const credentials = Buffer.from(
    `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
  ).toString('base64');

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  const { access_token, expires_in } = await res.json();
  session.accessToken = access_token;
  session.tokenExpiresAt = Date.now() + expires_in * 1000;
}

// Fetch user's top tracks (short/medium/long term, up to 50)
export async function getTopTracks(session: SpotifySession, options: { limit?: number; timeRange?: string } = {}) {
  const { limit = RECCOBEATS_LIMIT, timeRange = 'medium_term' } = options;
  if (limit > RECCOBEATS_LIMIT) {
    throw new Error("Must analyze between 1-40 tracks");
  }
  const params = new URLSearchParams({ limit: String(limit), time_range: timeRange });
  const data = await spotifyFetch(session, `/me/top/tracks?${params}`);
  return data.items as any[];
}



// Fetch basic user profile
export async function getMe(session: SpotifySession) {
  return spotifyFetch(session, '/me');
}

export async function getSearch(session: SpotifySession, options: {
  term: string,
  types: ('album' | 'artist')[],
}): Promise<any> {
  const { term, types } = options;
  return spotifyFetch(session, `/search?q=${encodeURIComponent(term)}&type=${encodeURIComponent(types.join(','))}`);
}
