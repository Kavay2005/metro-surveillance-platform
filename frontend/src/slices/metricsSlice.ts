import { createSlice, PayloadAction } from "@reduxjs/toolkit";

interface MetricsState {
  timeRange: "1h" | "6h" | "24h" | "7d" | "30d";
  selectedChartMetric: "alertsOverTime" | "alertsByStation" | "alertsByType" | "responseTime";
}

const initialState: MetricsState = {
  timeRange: "24h",
  selectedChartMetric: "alertsOverTime",
};

export const metricsSlice = createSlice({
  name: "metrics",
  initialState,
  reducers: {
    setTimeRange: (state, action: PayloadAction<"1h" | "6h" | "24h" | "7d" | "30d">) => {
      state.timeRange = action.payload;
    },
    setSelectedChartMetric: (
      state,
      action: PayloadAction<"alertsOverTime" | "alertsByStation" | "alertsByType" | "responseTime">
    ) => {
      state.selectedChartMetric = action.payload;
    },
  },
});

export const { setTimeRange, setSelectedChartMetric } = metricsSlice.actions;
export const metricsReducer = metricsSlice.reducer;
