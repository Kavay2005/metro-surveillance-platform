import { configureStore } from "@reduxjs/toolkit";
import { baseApi } from "./api/baseApi";
import { authReducer } from "./slices/authSlice";
import { zoneReducer } from "./slices/zoneSlice";
import { metricsReducer } from "./slices/metricsSlice";
import { alertReducer } from "./slices/alertSlice";
import { cameraReducer } from "./slices/cameraSlice";
import { uiReducer } from "./slices/uiSlice";
import { settingsReducer } from "./slices/settingsSlice";
export const store = configureStore({
  reducer: {
    auth: authReducer,
    zone: zoneReducer,
    metrics: metricsReducer,
    alert: alertReducer,
    camera: cameraReducer,
    ui: uiReducer,
    settings: settingsReducer,
    [baseApi.reducerPath]: baseApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(baseApi.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
