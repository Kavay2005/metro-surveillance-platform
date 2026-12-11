import { createSlice, PayloadAction } from "@reduxjs/toolkit";

interface CameraHealthMap {
  [cameraId: string]: {
    status: "online" | "offline" | "degraded";
    fps: number;
    lastSeen: string;
  };
}

interface CameraState {
  health: CameraHealthMap;
  selectedCameraId: string | null;
}

const initialState: CameraState = {
  health: {},
  selectedCameraId: null,
};

export const cameraSlice = createSlice({
  name: "camera",
  initialState,
  reducers: {
    updateCameraHealth: (
      state,
      action: PayloadAction<{ cameraId: string; status: "online" | "offline" | "degraded"; fps: number; timestamp: string }>
    ) => {
      state.health[action.payload.cameraId] = {
        status: action.payload.status,
        fps: action.payload.fps,
        lastSeen: action.payload.timestamp,
      };
    },
    selectCamera: (state, action: PayloadAction<string | null>) => {
      state.selectedCameraId = action.payload;
    },
  },
});

export const { updateCameraHealth, selectCamera } = cameraSlice.actions;
export const cameraReducer = cameraSlice.reducer;
