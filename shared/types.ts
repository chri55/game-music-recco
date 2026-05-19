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
  mode: number
  speechiness: number
  loudness: number
  loudnessRaw: number
  energyStd: number
  valenceStd: number
  tempoStd: number
  danceabilityStd: number
  instrumentalnessStd: number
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
  rating: number       // normalized 0–10 across all sources
  ratingCount: number
  popularityScore: number  // Bayesian confidence-weighted rating for cross-source sorting
  genres: string[]
  themeTags: string[]
  keywordTags: string[]
  image: string | null
  url: string | null
  source: GameSource
}

export interface TrackSummary {
  id: string
  name: string
  artist: string
  image: string | null
}

export interface RecommendGamesResponse {
  profile: TasteProfile
  themes: string[]
  keywords: string[]
  games: GameResult[]
  tracks: TrackSummary[]
}

export interface ScorerEntry {
  id: number
  name: string
  score: number
  sensitivities: Record<string, number>
}

export interface GameInfo {
  id: number
  name: string
  versionTitle?: string
  platforms?: string[]
  cover: string | null
  source: 'igdb' | 'rawg'
  genres: Array<{ id?: number; name: string; slug?: string }>
  themes: Array<{ id?: number; name: string }>
  keywords: Array<{ id?: number; name: string; slug?: string }>
}

export interface SpotifySearchResult {
  id: string
  name: string
  type: 'playlist' | 'album'
  url: string
  image: string | null
  owner: string
}

export interface DevScoreResponse {
  genreScores: ScorerEntry[]
  themeScores: ScorerEntry[]
  keywordScores: ScorerEntry[]
  selectedGenreIds: number[]
  selectedThemeIds: number[]
  selectedKeywordIds: number[]
}

export interface DevAnalysisResponse {
  profile: TasteProfile
  description: Record<string, string>
  genreScores: ScorerEntry[]
  themeScores: ScorerEntry[]
  keywordScores: ScorerEntry[]
  selectedGenreIds: number[]
  selectedThemeIds: number[]
  selectedKeywordIds: number[]
}

export interface AudioTarget {
  energy?: number;
  valence?: number;
  danceability?: number;
  acousticness?: number;
  instrumentalness?: number;
  tempo?: number;
}

export interface MusicSeedsResponse {
  genreSeeds: string[];
  audioTarget: AudioTarget;
}

export interface GenreSearchItem {
  id: string;
  name: string;
  genres?: string[];   // artists
  artist?: string;     // albums
}

export interface GenreSearchResponse {
  genre: string;
  type: 'artist' | 'album';
  count: number;
  items: GenreSearchItem[];
}

export interface RankedGame {
  igdbId: number;
  name: string;
  rank: number;
  themes: string[];
  genres: string[];
  keywords: string[];
}

export interface ArtistResult {
  id: string;
  name: string;
  image: string | null;
  genres: string[];
  url: string;
  matchedGenre: string;
}

export interface AlbumResult {
  id: string;
  name: string;
  artist: string;
  artistUrl: string | null;
  image: string | null;
  releaseDate: string;
  url: string;
  matchedGenre: string;
  totalTracks?: number;
}

export interface MusicRecommendResponse {
  genreSeeds: string[];
  matchedTags: string[];
  artists: ArtistResult[];
  albums: AlbumResult[];
}

export type DiscoveryMode = 'default' | 'new' | 'hipster';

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
