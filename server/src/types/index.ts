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
