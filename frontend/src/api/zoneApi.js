import { baseApi } from './baseApi';

export const zoneApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getZones: builder.query({
      query: () => '/zones',
      providesTags: (result) =>
        result
          ? [...result.map(({ id }) => ({ type: 'Zone', id })), { type: 'Zone', id: 'LIST' }]
          : [{ type: 'Zone', id: 'LIST' }],
    }),
    getZoneById: builder.query({
      query: (zoneId) => `/zones/${zoneId}`,
      providesTags: (result, error, id) => [{ type: 'Zone', id }],
    }),
    updateZoneThresholds: builder.mutation({
      query: ({ zoneId, data }) => ({
        url: `/zones/${zoneId}/thresholds`,
        method: 'PATCH',
        body: data,
      }),
      invalidatesTags: (result, error, { zoneId }) => [
        { type: 'Zone', id: zoneId },
        { type: 'Zone', id: 'LIST' },
      ],
    }),
  }),
});

export const { useGetZonesQuery, useGetZoneByIdQuery, useUpdateZoneThresholdsMutation } = zoneApi;
