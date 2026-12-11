import { createSlice, PayloadAction } from "@reduxjs/toolkit";

interface SettingsState {
  soundVolume: number; // 0.0 to 1.0
  autoAcknowledgeWarnings: boolean;
  highContrastMode: boolean;
}

const initialState: SettingsState = {
  soundVolume: 0.75,
  autoAcknowledgeWarnings: false,
  highContrastMode: false,
};

export const settingsSlice = createSlice({
  name: "settings",
  initialState,
  reducers: {
    setSoundVolume: (state, action: PayloadAction<number>) => {
      state.soundVolume = Math.max(0, Math.min(1, action.payload));
    },
    toggleAutoAcknowledge: (state) => {
      state.autoAcknowledgeWarnings = !state.autoAcknowledgeWarnings;
    },
    toggleHighContrast: (state) => {
      state.highContrastMode = !state.highContrastMode;
    },
  },
});

export const { setSoundVolume, toggleAutoAcknowledge, toggleHighContrast } = settingsSlice.actions;
export const settingsReducer = settingsSlice.reducer;
