// Shared between server and client

export type GameSource = 'rawg' | 'igdb'
export const ALL_SOURCES: GameSource[] = ['rawg', 'igdb']

export interface TasteProfile {
  energy: number
  valence: number
  danceability: number
  acousticness: number
  instrumentalness: number
  tempo: number
  tempoRaw: number
  trackCount: number
  key: number
  liveness: number
  mode: 1 | 0
  speechiness: number
  loudness: number
  loudnessRaw: number
}

export interface RawgCategory {
  id: number
  name: string
  slug: string
  games_count: number
}

export interface GameResult {
  id: number
  name: string
  released: string
  rating: number
  genres: string[]
  tags: string[]
  image: string | null
  source: GameSource
}

export interface RecommendGamesResponse {
  profile: TasteProfile
  genres: string[]
  tags: string[]
  games: GameResult[]
}

export interface ProfileTasteResponse {
  user: {
    id: string
    name: string
    image: string | null
  }
  timeRange: string
  tracksAnalyzed: number
  profile: TasteProfile
  description: Record<string, string>
  topTracks: Array<{
    id: string
    name: string
    artist: string
    album: string
    image: string | null
  }>
}
