import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { Alert } from "../types/alert";

interface AlertState {
  activeCriticalAlert: Alert | null;
  fallModalAlert: Alert | null;
  isFallModalOpen: boolean;
  soundEnabled: boolean;
  dismissedAlertIds: number[];
}

const initialState: AlertState = {
  activeCriticalAlert: null,
  fallModalAlert: null,
  isFallModalOpen: false,
  soundEnabled: false,
  dismissedAlertIds: [],
};

export const alertSlice = createSlice({
  name: "alert",
  initialState,
  reducers: {
    setActiveCriticalAlert: (state, action: PayloadAction<Alert | null>) => {
      state.activeCriticalAlert = action.payload;
    },
    dismissCriticalAlert: (state, action: PayloadAction<number>) => {
      state.dismissedAlertIds.push(action.payload);
      if (state.activeCriticalAlert?.id === action.payload) {
        state.activeCriticalAlert = null;
      }
    },
    openFallModal: (state, action: PayloadAction<Alert>) => {
      state.fallModalAlert = action.payload;
      state.isFallModalOpen = true;
    },
    closeFallModal: (state) => {
      state.isFallModalOpen = false;
      state.fallModalAlert = null;
    },
    toggleSound: (state) => {
      state.soundEnabled = !state.soundEnabled;
    },
    setSoundEnabled: (state, action: PayloadAction<boolean>) => {
      state.soundEnabled = action.payload;
    },
  },
});

export const {
  setActiveCriticalAlert,
  dismissCriticalAlert,
  openFallModal,
  closeFallModal,
  toggleSound,
  setSoundEnabled,
} = alertSlice.actions;

export const alertReducer = alertSlice.reducer;
