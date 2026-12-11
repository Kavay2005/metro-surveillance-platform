import { createSlice, PayloadAction } from "@reduxjs/toolkit";

interface UiState {
  wsConnected: boolean;
  activeTab: string;
}

const initialState: UiState = {
  wsConnected: false,
  activeTab: "overview",
};

export const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    setWsConnected: (state, action: PayloadAction<boolean>) => {
      state.wsConnected = action.payload;
    },
    setActiveTab: (state, action: PayloadAction<string>) => {
      state.activeTab = action.payload;
    },
  },
});

export const { setWsConnected, setActiveTab } = uiSlice.actions;
export const uiReducer = uiSlice.reducer;
