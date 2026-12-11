import { baseApi } from './baseApi';
import { wsClient } from './websocket';
import { CHART_MAX_POINTS } from '../utils/constants';

export const metricApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getFootfallSummary: builder.query({
      query: () => '/metrics/summary',
      providesTags: ['Summary'],
      async onCacheEntryAdded(arg, { updateCachedData, cacheDataLoaded, cacheEntryRemoved }) {
        try {
          await cacheDataLoaded;
          const unsubscribe = wsClient.subscribe((event) => {
            if (event.type === 'metric_update') {
              updateCachedData((draft) => {
                if (draft) {
                  draft.total_occupancy = Math.max(0, draft.total_occupancy + event.entries - event.exits);
                  draft.total_entries_today = (draft.total_entries_today || 0) + event.entries;
                  draft.total_exits_today = (draft.total_exits_today || 0) + event.exits;
                  draft.net_flow = draft.total_entries_today - draft.total_exits_today;
                }
              });
            } else if (event.type === 'fall_alert' || event.type === 'crowd_critical') {
              updateCachedData((draft) => {
                if (draft) {
                  draft.active_alerts_count = (draft.active_alerts_count || 0) + 1;
                  draft.last_incident_time = event.timestamp;
                }
              });
            }
          });
          await cacheEntryRemoved;
          unsubscribe();
        } catch {
          // ignore cache error on unmount
        }
      },
    }),
    getMetricsHistory: builder.query({
      query: (params) => {
        const queryParams = new URLSearchParams();
        if (params && params.zoneId) queryParams.set('zone_id', String(params.zoneId));
        if (params && params.limit) queryParams.set('limit', String(params.limit));
        const qs = queryParams.toString();
        return `/metrics/history${qs ? `?${qs}` : ''}`;
      },
      providesTags: ['Metric'],
      async onCacheEntryAdded(arg, { updateCachedData, cacheDataLoaded, cacheEntryRemoved }) {
        try {
          await cacheDataLoaded;
          const targetZoneId = arg && arg.zoneId;

          const unsubscribe = wsClient.subscribe((event) => {
            if (event.type === 'metric_update') {
              if (!targetZoneId || event.zone_id === targetZoneId) {
                updateCachedData((draft) => {
                  if (draft && Array.isArray(draft)) {
                    draft.push({
                      id: Date.now(),
                      zone_id: event.zone_id,
                      occupancy: event.occupancy,
                      entries: event.entries,
                      exits: event.exits,
                      density_level: event.density_level,
                      timestamp: event.timestamp,
                    });
                    if (draft.length > CHART_MAX_POINTS) {
                      draft.shift(); // Bound memory consumption
                    }
                  }
                });
              }
            }
          });
          await cacheEntryRemoved;
          unsubscribe();
        } catch {
          // ignore cache errors
        }
      },
    }),
  }),
});

export const { useGetFootfallSummaryQuery, useGetMetricsHistoryQuery } = metricApi;
