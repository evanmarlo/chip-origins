
import { configureStore } from '@reduxjs/toolkit';
import factoryReducer from './factorySlice';
import authReducer from '../auth/authSlice';

export const store = configureStore({
  reducer: {
    factory: factoryReducer,
    auth: authReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

