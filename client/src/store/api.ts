import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { ProfileTasteResponse, RecommendGamesResponse } from '@game-music-rec/shared';

export interface RecommendGamesParams {
  timeRange?: 'short_term' | 'medium_term' | 'long_term';
  count?: number;
  platforms?: string;
  releasedAfter?: string;
  releasedBefore?: string;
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
    getGameRecommendations: builder.query<RecommendGamesResponse, RecommendGamesParams>({
      query: (params = {}) => {
        const q = new URLSearchParams();
        if (params.timeRange) q.set('timeRange', params.timeRange);
        if (params.count) q.set('count', String(params.count));
        if (params.platforms) q.set('platforms', params.platforms);
        if (params.releasedAfter) q.set('releasedAfter', params.releasedAfter);
        if (params.releasedBefore) q.set('releasedBefore', params.releasedBefore);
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
} = api;
