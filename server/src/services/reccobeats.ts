import { RECCOBEATS_LIMIT } from '../types/index.ts';

const RECCO_BEATS_API = 'https://api.reccobeats.com/v1';

async function reccoBeatsFetch(path: string, options: RequestInit = {}) {
  const res = await fetch(`${RECCO_BEATS_API}${path}`, {
    ...options,
    headers: {
      'Accept': 'application/json',
      ...(options.headers as Record<string, string>),
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`ReccoBeats API Error ${res.status}: ${err?.error?.message ?? path}`);
  }

  return await res.json();
}

// Fetch audio features for up to RECCOBEATS_LIMIT (40) track IDs at once
export async function getAudioFeatures(trackIds: string[]) {
  const params = new URLSearchParams({ ids: trackIds.join(',') });
  const data = await reccoBeatsFetch(`/audio-features?${params}`);
  return data.content as any[];
}

// Fetch audio features for any number of tracks by batching in chunks of RECCOBEATS_LIMIT
export async function getAudioFeaturesInBatches(trackIds: string[]): Promise<any[]> {
  const results: any[] = []
  for (let i = 0; i < trackIds.length; i += RECCOBEATS_LIMIT) {
    const batch = trackIds.slice(i, i + RECCOBEATS_LIMIT)
    const features = await getAudioFeatures(batch)
    results.push(...features)
  }
  return results
}
