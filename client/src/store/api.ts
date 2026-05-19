import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { ProfileTasteResponse, RecommendGamesResponse, DevAnalysisResponse, DevScoreResponse, GameInfo, SpotifySearchResult, TasteProfile, ArtistResult, AlbumResult, RankedGame, MusicSeedsResponse, GenreSearchResponse } from '@game-music-rec/shared';

export interface MusicRecommendParams {
  games: RankedGame[];
  includeHistory?: boolean;
  count?: number;
}

export interface RecommendGamesParams {
  timeRange?: 'short_term' | 'medium_term' | 'long_term';
  count?: number;
  sources?: string;
  platforms?: string;
  releasedAfter?: string;
  releasedBefore?: string;
  spotifyType?: 'playlist' | 'album';
  spotifyId?: string;
}

export const api = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({
    baseUrl: '/api/v1',
    credentials: 'include',
  }),
  endpoints: (builder) => ({
    getHealth: builder.query<{ status: string; authed: boolean }, void>({
      query: () => '/health',
    }),
    getTasteProfile: builder.query<ProfileTasteResponse, { timeRange?: string; limit?: number }>({
      query: ({ timeRange = 'medium_term', limit = 50 } = {}) =>
        `/profile/taste?timeRange=${timeRange}&limit=${limit}`,
    }),
    getDevAnalysis: builder.query<DevAnalysisResponse, { spotifyType?: 'playlist' | 'album'; spotifyId?: string; timeRange?: string }>({
      query: (params = {}) => {
        const q = new URLSearchParams();
        if (params.spotifyType) q.set('spotifyType', params.spotifyType);
        if (params.spotifyId) q.set('spotifyId', params.spotifyId);
        if (params.timeRange) q.set('timeRange', params.timeRange);
        return `/dev/analyze?${q}`;
      },
    }),
    getDevGame: builder.query<GameInfo[], { search: string; source?: 'igdb' | 'rawg' }>({
      query: ({ search, source = 'igdb' }) =>
        `/dev/game?search=${encodeURIComponent(search)}&source=${source}`,
    }),
    getSpotifySearch: builder.query<SpotifySearchResult[], string>({
      query: q => `/dev/spotify-search?q=${encodeURIComponent(q)}`,
    }),
    getDevScore: builder.query<DevScoreResponse, Partial<TasteProfile>>({
      query: (profile) => {
        const q = new URLSearchParams()
        Object.entries(profile).forEach(([k, v]) => q.set(k, String(v)))
        return `/dev/score?${q}`
      },
    }),
    getGameRecommendations: builder.query<RecommendGamesResponse, RecommendGamesParams>({
      query: (params = {}) => {
        const q = new URLSearchParams();
        if (params.timeRange) q.set('timeRange', params.timeRange);
        if (params.count) q.set('count', String(params.count));
        if (params.sources) q.set('sources', params.sources);
        if (params.platforms) q.set('platforms', params.platforms);
        if (params.releasedAfter) q.set('releasedAfter', params.releasedAfter);
        if (params.releasedBefore) q.set('releasedBefore', params.releasedBefore);
        if (params.spotifyType) q.set('spotifyType', params.spotifyType);
        if (params.spotifyId) q.set('spotifyId', params.spotifyId);
        return `/recommend/games?${q}`;
      },
    }),
    searchGame: builder.query<GameInfo[], string>({
      query: q => `/search/game?q=${encodeURIComponent(q)}`,
    }),
    getMusicSeeds: builder.query<MusicSeedsResponse, RankedGame[]>({
      query: games => ({
        url: '/dev/music-seeds',
        method: 'POST',
        body: { games },
      }),
    }),
    getGenreSearch: builder.query<GenreSearchResponse, { genre: string; type: 'artist' | 'album' }>({
      query: ({ genre, type }) =>
        `/dev/genre-search?genre=${encodeURIComponent(genre)}&type=${type}`,
    }),
    getArtistRecommendations: builder.query<ArtistResult[], MusicRecommendParams>({
      query: ({ games, includeHistory = false, count = 10 }) => ({
        url: '/recommend/artists',
        method: 'POST',
        body: { games, includeHistory, count },
      }),
    }),
    getAlbumRecommendations: builder.query<AlbumResult[], MusicRecommendParams>({
      query: ({ games, includeHistory = false, count = 10 }) => ({
        url: '/recommend/albums',
        method: 'POST',
        body: { games, includeHistory, count },
      }),
    }),
  }),
});

export const {
  useGetHealthQuery,
  useGetTasteProfileQuery,
  useGetGameRecommendationsQuery,
  useLazyGetGameRecommendationsQuery,
  useLazyGetHealthQuery,
  useLazyGetDevAnalysisQuery,
  useLazyGetDevGameQuery,
  useLazyGetSpotifySearchQuery,
  useGetDevScoreQuery,
  useLazySearchGameQuery,
  useLazyGetArtistRecommendationsQuery,
  useLazyGetAlbumRecommendationsQuery,
  useLazyGetMusicSeedsQuery,
  useLazyGetGenreSearchQuery,
} = api;
