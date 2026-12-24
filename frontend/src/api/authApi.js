import { baseApi } from './baseApi';

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation({
      query: (credentials) => ({ url: '/auth/login', method: 'POST', body: credentials }),
      invalidatesTags: ['User'],
    }),
    bootstrapAdmin: builder.mutation({
      query: ({ email, bootstrapKey }) => ({
        url: '/auth/bootstrap-admin',
        method: 'POST',
        body: { email },
        headers: { 'X-Admin-Bootstrap-Key': bootstrapKey },
      }),
    }),
    changePassword: builder.mutation({
      query: ({ newPassword }) => ({
        url: '/auth/change-password',
        method: 'POST',
        body: { new_password: newPassword },
      }),
      invalidatesTags: ['User'],
    }),
    getProfile: builder.query({
      query: () => '/auth/profile',
      providesTags: ['User'],
    }),
  }),
});

export const {
  useLoginMutation,
  useBootstrapAdminMutation,
  useChangePasswordMutation,
  useGetProfileQuery,
} = authApi;
