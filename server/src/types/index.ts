// ReccoBeats audio feature limit - 40 IDs per request max
export const RECCOBEATS_LIMIT = 40;
// Max tracks to fetch from a playlist or album before batching audio features
export const PLAYLIST_TRACK_LIMIT = 200;
export const RECOMMENDATIONS_UPPER_LIMIT = 40;
export const RECOMMENDATIONS_DEFAULT = 10;

declare module 'express-session' {
  interface SessionData {
    userId?: string
    accessToken?: string
    refreshToken?: string
    oauthState?: string
    tokenExpiresAt?: number
    spotifyCache?: {
      key: string
      audioFeatures: any[]
      trackSummaries: Array<{ id: string; name: string; artist: string; image: string | null }>
    },
    codeVerifier?: string,
  }
}

export {};
