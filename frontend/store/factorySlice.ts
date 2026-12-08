
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

export interface Factory {
  plant_code: string;
  city: string;
  state: string;
  country: string;
  location: string;
  average_rating: number | null;
  rating_count: number;
}

export interface LookupResult {
  code: string;
  day_of_week: number | null;
  day_of_year: number | null;
  factory: Factory;
}

interface FactoryState {
  result: LookupResult | null;
  loading: boolean;
  error: string | null;
  factories: Factory[];
  directoryLoading: boolean;
  directoryError: string | null;
}

const initialState: FactoryState = {
  result: null,
  loading: false,
  error: null,
  factories: [],
  directoryLoading: false,
  directoryError: null,
};

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'http://144.39.117.2:8000/api';

// Existing POST request: look up a manufacturing code.
export const lookupFactory = createAsyncThunk<
  LookupResult,
  string,
  { rejectValue: string }
>('factory/lookup', async (code, { rejectWithValue }) => {
  try {
    const response = await fetch(`${API_BASE_URL}/scans/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code }),
    });

    const data = await response.json();

    if (!response.ok) {
      return rejectWithValue(
        data.error || JSON.stringify(data) || 'Factory lookup failed.'
      );
    }

    return data as LookupResult;
  } catch {
    return rejectWithValue(
      'Cannot connect to the backend. Check that Django is running.'
    );
  }
});

// New GET request: retrieve all factories.
export const fetchFactories = createAsyncThunk<
  Factory[],
  void,
  { rejectValue: string }
>('factory/fetchAll', async (_, { rejectWithValue }) => {
  try {
    const response = await fetch(`${API_BASE_URL}/factories/`);

    if (!response.ok) {
      return rejectWithValue('Unable to load factory directory.');
    }

    return (await response.json()) as Factory[];
  } catch {
    return rejectWithValue(
      'Cannot connect to the backend. Check that Django is running.'
    );
  }
});

const factorySlice = createSlice({
  name: 'factory',
  initialState,
  reducers: {
    clearFactory: (state) => {
      state.result = null;
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(lookupFactory.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.result = null;
      })
      .addCase(lookupFactory.fulfilled, (state, action) => {
        state.loading = false;
        state.result = action.payload;
      })
      .addCase(lookupFactory.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Something went wrong.';
      })
      .addCase(fetchFactories.pending, (state) => {
        state.directoryLoading = true;
        state.directoryError = null;
      })
      .addCase(fetchFactories.fulfilled, (state, action) => {
        state.directoryLoading = false;
        state.factories = action.payload;
      })
      .addCase(fetchFactories.rejected, (state, action) => {
        state.directoryLoading = false;
        state.directoryError =
          action.payload || 'Unable to load factories.';
      });
  },
});

export const { clearFactory } = factorySlice.actions;
export default factorySlice.reducer;
