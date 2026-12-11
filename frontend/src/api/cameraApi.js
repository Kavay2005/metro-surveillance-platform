import { baseApi } from './baseApi';

export const cameraApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCameras: builder.query({
      query: () => '/cameras',
      providesTags: ['Camera'],
    }),
    getCameraById: builder.query({
      query: (id) => `/cameras/${id}`,
      providesTags: (result, error, id) => [{ type: 'Camera', id }],
    }),
  }),
});

export const { useGetCamerasQuery, useGetCameraByIdQuery } = cameraApi;
