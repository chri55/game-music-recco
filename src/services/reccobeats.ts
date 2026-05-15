const RECCO_BEATS_API = 'https://api.reccobeats.com/v1';

async function reccoBeatsFetch(path: string, options: RequestInit = {}) {
  const res = await fetch(`${RECCO_BEATS_API}${path}`, {
    ...options,
    headers: {
      'Accept': 'application/json',
      ...(options.headers as Record<string, string>),
    },
  });

  console.log({res});

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`Spotify API Error ${res.status}: ${err.error.message ?? path}`);
  }

  const body = await res.json();
  console.log({body});
  return body.content;
}

// Fetch audio features for up to 100 track IDs at once
export async function getAudioFeatures(trackIds: string[]) {
  console.log({trackIds});
  const params = new URLSearchParams({ ids: trackIds.join(',') });
  console.log({params});
  const data = await reccoBeatsFetch(`/audio-features?${params}`);
  return data as any[];
}
