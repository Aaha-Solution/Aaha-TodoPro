import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  trials: [],
  dashboardStats: {
    totalTrials: 0,
    okCount: 0,
    ngCount: 0,
    conditionalCount: 0,
    totalQty: 0,
    firstTimeRightRate: 0,
    recentTrials: [],
  },
  loading: false,
};

export const tryOutSlice = createSlice({
  name: 'tryOut',
  initialState,
  reducers: {
    setTrials: (state, action) => {
      state.trials = action.payload;
    },
    setDashboardStats: (state, action) => {
      state.dashboardStats = action.payload;
    },
  },
});

export const { setTrials, setDashboardStats } = tryOutSlice.actions;
export default tryOutSlice.reducer;
