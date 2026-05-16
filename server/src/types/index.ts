// Reccobeats audio feature limit
export const RECCOBEATS_LIMIT = 40;
export const RECOMMENDATIONS_UPPER_LIMIT = 40;
export const RECOMMENDATIONS_DEFAULT = 10;

declare module 'express-session' {
  interface SessionData {
    userId?: string
    accessToken?: string
    refreshToken?: string
    oauthState?: string
    tokenExpiresAt?: number
  }
}

export {};
