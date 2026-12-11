import { createSlice, PayloadAction } from "@reduxjs/toolkit";

interface ZoneState {
  selectedZoneId: number | null;
  drawerOpen: boolean;
}

const initialState: ZoneState = {
  selectedZoneId: null,
  drawerOpen: false,
};

export const zoneSlice = createSlice({
  name: "zone",
  initialState,
  reducers: {
    selectZone: (state, action: PayloadAction<number | null>) => {
      state.selectedZoneId = action.payload;
      state.drawerOpen = action.payload !== null;
    },
    closeZoneDrawer: (state) => {
      state.drawerOpen = false;
    },
  },
});

export const { selectZone, closeZoneDrawer } = zoneSlice.actions;
export const zoneReducer = zoneSlice.reducer;
