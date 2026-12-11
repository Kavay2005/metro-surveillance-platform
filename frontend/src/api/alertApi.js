import { baseApi } from './baseApi';
import { wsClient } from './websocket';

export const alertApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAlerts: builder.query({
      query: (params) => {
        const queryParams = new URLSearchParams();
        if (params && params.status) queryParams.set('status', params.status);
        if (params && params.severity) queryParams.set('severity', params.severity);
        if (params && params.limit) queryParams.set('limit', String(params.limit));
        const qs = queryParams.toString();
        return `/alerts${qs ? `?${qs}` : ''}`;
      },
      providesTags: (result) =>
        result
          ? [...result.map(({ id }) => ({ type: 'Alert', id })), { type: 'Alert', id: 'LIST' }]
          : [{ type: 'Alert', id: 'LIST' }],
      async onCacheEntryAdded(arg, { updateCachedData, cacheDataLoaded, cacheEntryRemoved }) {
        try {
          await cacheDataLoaded;
          const unsubscribe = wsClient.subscribe((event) => {
            if (event.type === 'fall_alert') {
              updateCachedData((draft) => {
                if (draft && Array.isArray(draft)) {
                  draft.unshift({
                    id: event.alert_id,
                    alert_type: 'FALL_DETECTED',
                    severity: 'critical',
                    zone_id: event.zone_id,
                    camera_id: event.camera_id,
                    confidence: event.confidence,
                    message: event.message,
                    clip_url: event.clip_url,
                    status: 'new',
                    timestamp: event.timestamp,
                  });
                  if (draft.length > 100) draft.pop();
                }
              });
            } else if (event.type === 'crowd_critical' || event.type === 'crowd_warning') {
              updateCachedData((draft) => {
                if (draft && Array.isArray(draft)) {
                  draft.unshift({
                    id: Date.now(),
                    alert_type: event.type === 'crowd_critical' ? 'CROWD_CRITICAL' : 'CROWD_WARNING',
                    severity: event.type === 'crowd_critical' ? 'critical' : 'warning',
                    zone_id: event.zone_id,
                    confidence: 1.0,
                    message: event.message,
                    status: 'new',
                    timestamp: event.timestamp,
                  });
                  if (draft.length > 100) draft.pop();
                }
              });
            }
          });
          await cacheEntryRemoved;
          unsubscribe();
        } catch {
          // ignore cache errors
        }
      },
    }),
    acknowledgeAlert: builder.mutation({
      query: ({ alertId, operatorName }) => ({
        url: `/alerts/${alertId}/acknowledge`,
        method: 'POST',
        body: { acknowledged_by: operatorName || 'Operator' },
      }),
      async onQueryStarted({ alertId, operatorName }, { dispatch, queryFulfilled }) {
        const patchResult = dispatch(
          alertApi.util.updateQueryData('getAlerts', undefined, (draft) => {
            if (draft && Array.isArray(draft)) {
              const alert = draft.find((a) => a.id === alertId);
              if (alert) {
                alert.status = 'acknowledged';
                alert.acknowledged_by = operatorName || 'Operator';
              }
            }
          })
        );
        try {
          await queryFulfilled;
        } catch {
          patchResult.undo();
        }
      },
      invalidatesTags: (result, error, { alertId }) => [
        { type: 'Alert', id: alertId },
        { type: 'Alert', id: 'LIST' },
      ],
    }),
    markFalseAlarm: builder.mutation({
      query: ({ alertId, operatorName }) => ({
        url: `/alerts/${alertId}/false-alarm`,
        method: 'POST',
        body: { acknowledged_by: operatorName || 'Operator' },
      }),
      async onQueryStarted({ alertId, operatorName }, { dispatch, queryFulfilled }) {
        const patchResult = dispatch(
          alertApi.util.updateQueryData('getAlerts', undefined, (draft) => {
            if (draft && Array.isArray(draft)) {
              const alert = draft.find((a) => a.id === alertId);
              if (alert) {
                alert.status = 'false_alarm';
                alert.acknowledged_by = operatorName || 'Operator';
              }
            }
          })
        );
        try {
          await queryFulfilled;
        } catch {
          patchResult.undo();
        }
      },
      invalidatesTags: (result, error, { alertId }) => [
        { type: 'Alert', id: alertId },
        { type: 'Alert', id: 'LIST' },
      ],
    }),
  }),
});

export const {
  useGetAlertsQuery,
  useAcknowledgeAlertMutation,
  useMarkFalseAlarmMutation,
} = alertApi;
