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
    createCamera: builder.mutation({
      query: (body) => ({
        url: '/cameras',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Camera', { type: 'Zone', id: 'LIST' }],
    }),
    updateCamera: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/cameras/${id}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: ['Camera', { type: 'Zone', id: 'LIST' }],
    }),
    deleteCamera: builder.mutation({
      query: (id) => ({
        url: `/cameras/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Camera'],
    }),
  }),
});

export const {
  useGetCamerasQuery,
  useGetCameraByIdQuery,
  useCreateCameraMutation,
  useUpdateCameraMutation,
  useDeleteCameraMutation,
} = cameraApi;
