import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface PendingAssignment {
  assignment_id: number;
  quiz_id: number;
  quiz_name: string;
  quiz_number?: number; // missing from an older server
  unit_name: string;
  category_id: number;
  assigned_at: string;
}

interface PendingAssignmentsState {
  assignments: PendingAssignment[];
}

const initialState: PendingAssignmentsState = { assignments: [] };

export const pendingAssignmentsSlice = createSlice({
  name: 'pendingAssignments',
  initialState,
  reducers: {
    setPendingAssignments: (state, action: PayloadAction<PendingAssignment[]>) => {
      state.assignments = action.payload;
    },
    removeAssignment: (state, action: PayloadAction<number>) => {
      state.assignments = state.assignments.filter(a => a.quiz_id !== action.payload);
    },
    clearPendingAssignments: (state) => {
      state.assignments = [];
    },
  },
});

export const { setPendingAssignments, removeAssignment, clearPendingAssignments } = pendingAssignmentsSlice.actions;
export default pendingAssignmentsSlice.reducer;
