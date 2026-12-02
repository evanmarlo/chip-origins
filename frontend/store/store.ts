
import { configureStore } from '@reduxjs/toolkit';
import factoryReducer from './factorySlice';

export const store = configureStore({
  reducer: {
    factory: factoryReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
