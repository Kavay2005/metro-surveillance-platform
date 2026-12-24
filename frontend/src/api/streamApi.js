import { baseApi } from './baseApi';

export const streamApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    startStream: builder.mutation({
      query: ({ cameraId, cameraUrl }) => ({
        url: `/streams/${cameraId}/start`,
        method: 'POST',
        body: { camera_url: cameraUrl },
      }),
      invalidatesTags: (result, error, { cameraId }) => [
        { type: 'Camera', id: cameraId },
        { type: 'Camera', id: 'LIST' },
      ],
    }),
    stopStream: builder.mutation({
      query: (cameraId) => ({ url: `/streams/${cameraId}/stop`, method: 'POST' }),
      invalidatesTags: (result, error, cameraId) => [
        { type: 'Camera', id: cameraId },
        { type: 'Camera', id: 'LIST' },
      ],
    }),
    createFeedTicket: builder.mutation({
      query: ({ cameraId }) => ({
        url: `/streams/${cameraId}/feed-ticket`,
        method: 'POST',
      }),
    }),
    getLiveTelemetry: builder.query({
      query: (cameraId) => `/telemetry/${cameraId}/live`,
      providesTags: (result, error, cameraId) => [{ type: 'Metric', id: `TELEMETRY_${cameraId}` }],
    }),
    getTelemetryHistory: builder.query({
      query: ({ cameraId, limit = 50 }) => `/telemetry/${cameraId}/history?limit=${limit}`,
      providesTags: (result, error, { cameraId }) => [{ type: 'Metric', id: `HISTORY_${cameraId}` }],
    }),
  }),
});

export const {
  useStartStreamMutation,
  useStopStreamMutation,
  useCreateFeedTicketMutation,
  useGetLiveTelemetryQuery,
  useGetTelemetryHistoryQuery,
} = streamApi;
