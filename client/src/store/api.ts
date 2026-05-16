import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { ProfileTasteResponse, RecommendGamesResponse, DevAnalysisResponse, GameInfo } from '@game-music-rec/shared';

export interface RecommendGamesParams {
  timeRange?: 'short_term' | 'medium_term' | 'long_term';
  count?: number;
  sources?: string;
  platforms?: string;
  releasedAfter?: string;
  releasedBefore?: string;
  playlistUrl?: string;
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
    getDevAnalysis: builder.query<DevAnalysisResponse, { playlistUrl?: string; timeRange?: string }>({
      query: (params = {}) => {
        const q = new URLSearchParams();
        if (params.playlistUrl) q.set('playlistUrl', params.playlistUrl);
        if (params.timeRange) q.set('timeRange', params.timeRange);
        return `/dev/analyze?${q}`;
      },
    }),
    getDevGame: builder.query<GameInfo[], { search: string; source?: 'igdb' | 'rawg' }>({
      query: ({ search, source = 'igdb' }) =>
        `/dev/game?search=${encodeURIComponent(search)}&source=${source}`,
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
        if (params.playlistUrl) q.set('playlistUrl', params.playlistUrl);
        return `/recommend/games?${q}`;
      },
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
} = api;
