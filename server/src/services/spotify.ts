import type { Session, SessionData } from 'express-session';
import { RECCOBEATS_LIMIT, PLAYLIST_TRACK_LIMIT } from '../types';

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
    const body = await res.json().catch(() => ({}));
    const e: any = new Error(`Spotify API error ${res.status}: ${body?.error?.message ?? path}`)
    e.spotifyStatus = res.status
    e.spotifyPath = path
    throw e
  }

  return res.json();
}



async function refreshAccessToken(session: SpotifySession) {
  // Tokens were issued via PKCE (public-client flow), so the refresh must
  // use client_id in the body — no client_secret / Basic auth header.
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: session.refreshToken ?? '',
    client_id: process.env.SPOTIFY_CLIENT_ID as string,
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  if (!res.ok) {
    throw new Error(`Token refresh failed: ${res.status} ${res.statusText}`);
  }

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

export function parseSpotifyUrl(url: string): { type: 'playlist' | 'album'; id: string } | null {
  // Matches open.spotify.com URLs and spotify: URI format
  const urlMatch = url.match(/open\.spotify\.com\/(playlist|album)\/([A-Za-z0-9]+)/)
  if (urlMatch) return { type: urlMatch[1] as 'playlist' | 'album', id: urlMatch[2] }
  const uriMatch = url.match(/^spotify:(playlist|album):([A-Za-z0-9]+)$/)
  if (uriMatch) return { type: uriMatch[1] as 'playlist' | 'album', id: uriMatch[2] }
  return null
}

export async function getPlaylistTracks(session: SpotifySession, playlistId: string, limit = PLAYLIST_TRACK_LIMIT): Promise<any[]> {
  const tracks: any[] = []
  const pageSize = 50
  let offset = 0
  while (tracks.length < limit) {
    const params = new URLSearchParams({ limit: String(pageSize), offset: String(offset), fields: 'items(track(id,name,artists(name),album(images(url))))' })
    const data = await spotifyFetch(session, `/playlists/${playlistId}/items?${params}`)
    const items: any[] = data.items ?? []
    const valid = items.map((i: any) => i.track).filter(Boolean)
    tracks.push(...valid)
    if (items.length < pageSize) break
    offset += pageSize
  }
  return tracks.slice(0, limit)
}

export async function getAlbumTracks(session: SpotifySession, albumId: string, limit = PLAYLIST_TRACK_LIMIT): Promise<any[]> {
  const tracks: any[] = []
  const pageSize = 50
  let offset = 0
  while (tracks.length < limit) {
    const params = new URLSearchParams({ limit: String(pageSize), offset: String(offset) })
    const data = await spotifyFetch(session, `/albums/${albumId}/tracks?${params}`)
    const items: any[] = data.items ?? []
    tracks.push(...items)
    if (items.length < pageSize) break
    offset += pageSize
  }
  return tracks.slice(0, limit)
}

export async function getAlbumInfo(session: SpotifySession, albumId: string): Promise<{ image: string | null }> {
  const data = await spotifyFetch(session, `/albums/${albumId}?fields=images`)
  return { image: data.images?.[0]?.url ?? null }
}

export async function getTopArtists(session: SpotifySession, timeRange = 'medium_term', limit = 20): Promise<any[]> {
  const params = new URLSearchParams({ limit: String(limit), time_range: timeRange });
  const data = await spotifyFetch(session, `/me/top/artists?${params}`);
  return data.items as any[];
}

export async function getSavedAlbumIds(session: SpotifySession): Promise<Set<string>> {
  const ids = new Set<string>();
  const pageSize = 50;
  let offset = 0;
  while (true) {
    const params = new URLSearchParams({ limit: String(pageSize), offset: String(offset) });
    const data = await spotifyFetch(session, `/me/albums?${params}`);
    const items: any[] = data.items ?? [];
    for (const item of items) {
      if (item.album?.id) ids.add(item.album.id);
    }
    if (items.length < pageSize) break;
    offset += pageSize;
  }
  return ids;
}

export async function getFollowedArtistIds(session: SpotifySession): Promise<Set<string>> {
  const ids = new Set<string>();
  let after: string | null = null;
  while (true) {
    const params = new URLSearchParams({ type: 'artist', limit: '50' });
    if (after) params.set('after', after);
    const data = await spotifyFetch(session, `/me/following?${params}`);
    const items: any[] = data.artists?.items ?? [];
    for (const artist of items) ids.add(artist.id);
    after = data.artists?.cursors?.after ?? null;
    if (!after || items.length === 0) break;
  }
  return ids;
}

export async function searchByGenre(
  session: SpotifySession,
  genres: string | string[],
  limit = 10,
  offset = 0,
  tags: string[] = [],
  year?: string,
): Promise<{ artists: any[]; albums: any[] }> {
  const list = Array.isArray(genres) ? genres : [genres];
  const genreStr = `genre=${list.join(',')}`;
  const tagStr = tags.map(t => `tag:${t}`).join(' ');
  const yearStr = year ? `year:${year}` : '';
  const q = encodeURIComponent([genreStr, tagStr, yearStr].filter(Boolean).join('&')).replaceAll('%20', '+');
  const data = await spotifyFetch(session, `/search?q=${q}&type=album,artist&limit=${limit}&offset=${offset}`);
  return {
    artists: data.artists?.items ?? [],
    albums: data.albums?.items ?? [],
  };
}

export async function searchAlbumsByArtist(
  session: SpotifySession,
  artistName: string,
  limit = 5,
  year?: string,
): Promise<any[]> {
  const q = [`artist:"${artistName}"`, year ? `year:${year}` : ''].filter(Boolean).join(' ');
  const params = new URLSearchParams({ q, type: 'album', limit: String(limit) });
  const data = await spotifyFetch(session, `/search?${params}`);
  return data.albums?.items ?? [];
}

export async function searchArtistByName(session: SpotifySession, name: string): Promise<any | null> {
  const params = new URLSearchParams({ q: `artist:"${name}"`, type: 'artist', limit: '1' });
  const data = await spotifyFetch(session, `/search?${params}`);
  return data.artists?.items?.[0] ?? null;
}

export async function searchAlbumByTitle(
  session: SpotifySession,
  albumName: string,
  artistName: string,
  year?: string,
): Promise<any | null> {
  const parts = [`album:"${albumName}"`, `artist:"${artistName}"`];
  if (year) parts.push(`year:${year}`);
  const params = new URLSearchParams({ q: parts.join(' '), type: 'album', limit: '1' });
  const data = await spotifyFetch(session, `/search?${params}`);
  return data.albums?.items?.[0] ?? null;
}

export async function searchSpotify(session: SpotifySession, query: string) {
  const params = new URLSearchParams({ q: `${query} OST`, type: 'playlist,album', limit: '6' })
  const data = await spotifyFetch(session, `/search?${params}`)
  const playlists = (data.playlists?.items ?? []).map((p: any) => ({
    id: p.id,
    name: p.name,
    type: 'playlist' as const,
    url: p.external_urls?.spotify ?? '',
    image: p.images?.[0]?.url ?? null,
    owner: p.owner?.display_name ?? '',
  }))
  const albums = (data.albums?.items ?? []).map((a: any) => ({
    id: a.id,
    name: a.name,
    type: 'album' as const,
    url: a.external_urls?.spotify ?? '',
    image: a.images?.[0]?.url ?? null,
    owner: (a.artists ?? []).map((x: any) => x.name).join(', '),
  }))
  return [...playlists, ...albums]
}
