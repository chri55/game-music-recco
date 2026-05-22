const BASE_URL = 'https://ws.audioscrobbler.com/2.0';

async function lastfmFetch<T>(method: string, params: Record<string, string | number> = {}): Promise<T> {
  const API_KEY = process.env.LASTFM_API_KEY;
  if (!API_KEY) throw new Error('LASTFM_API_KEY is not set');

  const q = new URLSearchParams({
    method,
    api_key: API_KEY,
    format: 'json',
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
  });

  const res = await fetch(`${BASE_URL}?${q}`);
  if (!res.ok) throw new Error(`Last.fm API error ${res.status}: ${method}`);

  const data = await res.json();
  if (data.error) throw new Error(`Last.fm error ${data.error}: ${data.message}`);

  return data as T;
}

export interface LastfmArtist {
  name: string;
  mbid: string;
  url: string;
  listeners: number;
  image: string | null;
}

export interface LastfmAlbum {
  name: string;
  artist: string;
  mbid: string;
  url: string;
  image: string | null;
}

// GET top artists for a genre tag, ranked by listener count
// Fetches 50 so the full list can be cached and callers can pick randomly for variety.
export async function getTopArtistsByTag(tag: string, limit = 50, page = 1): Promise<LastfmArtist[]> {
  const data = await lastfmFetch<any>('tag.gettopartists', { tag, limit, page });
  const artists = data.topartists?.artist ?? [];
  return artists.map((a: any): LastfmArtist => ({
    name: a.name,
    mbid: a.mbid ?? '',
    url: a.url ?? '',
    listeners: parseInt(a.listeners ?? '0', 10),
    image: extractImage(a.image),
  }));
}

// GET top albums for a genre tag, ranked by listener count
// Fetches 50 so the full list can be cached and callers can pick randomly for variety.
export async function getTopAlbumsByTag(tag: string, limit = 50, page = 1): Promise<LastfmAlbum[]> {
  const data = await lastfmFetch<any>('tag.gettopalbums', { tag, limit, page });
  const albums = data.albums?.album ?? [];
  return albums
    .map((a: any): LastfmAlbum => ({
      name: a.name,
      artist: typeof a.artist === 'string' ? a.artist : (a.artist?.name ?? ''),
      mbid: a.mbid ?? '',
      url: a.url ?? '',
      image: extractImage(a.image),
    }))
    .filter((a: LastfmAlbum) => a.name && a.artist); // drop entries with missing name or artist
}

// Last.fm returns an array of image objects sized small/medium/large/extralarge — pick the largest
function extractImage(images: any[]): string | null {
  if (!Array.isArray(images)) return null;
  const order = ['extralarge', 'large', 'medium', 'small'];
  for (const size of order) {
    const match = images.find((img: any) => img.size === size);
    if (match?.['#text']) return match['#text'];
  }
  return null;
}
