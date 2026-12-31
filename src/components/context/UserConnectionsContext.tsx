import React, { createContext, useContext, useState } from 'react';

export type UserRowProps = {
  name: string;
  is_logged_in?: boolean;
  live_score?: number;
  live_total_score?: number;
  live_question_number?: number;
  live_user_answer?: string;
  // Video live quiz: the student finished watching the segment and is ready for its questions
  // (student_ready_for_question); the teacher's scoreboard shows a tick after the name.
  ready_for_question?: boolean;
};

// The group key (Django api/live_groups.py) of the users who have no group; a group's is its id.
// Every student should be in a group: only staff have none.
export const NO_GROUP = 'none';

type UserConnectionsContextType = {
  userRows: UserRowProps[];
  setUserRows: React.Dispatch<React.SetStateAction<UserRowProps[]>>;
  liveQuizId: string | null; // Add live_quiz_id state
  setLiveQuizId: React.Dispatch<React.SetStateAction<string | null>>; // Add setter for live_quiz_id
  liveQuestionNumber?: number; // Optional state for the user's own live question number
  setLiveQuestionNumber?: React.Dispatch<React.SetStateAction<number | undefined>>; // Optional setter for the user's own live question number
  groupsVersion: number; // goes up when someone's group was changed: ask Django for the groups again
  setGroupsVersion: React.Dispatch<React.SetStateAction<number>>;
  // The teacher's control panel, which has a tab per group:
  liveQuizzes: Record<string, string>; // each group's live quiz now: group key -> quiz id
  setLiveQuizzes: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  teacherGroupKey: string | null; // the group tab that's open (null: the first)
  setTeacherGroupKey: React.Dispatch<React.SetStateAction<string | null>>;
  chatGroupKey: string; // the group picked in the teacher's chat box, '' = all groups (kept here as the box unmounts when closed)
  setChatGroupKey: React.Dispatch<React.SetStateAction<string>>;
};

// Create the context
const UserConnectionsContext = createContext<UserConnectionsContextType | undefined>(undefined);

// Create the provider
export const UserConnectionsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [userRows, setUserRows] = useState<UserRowProps[]>([]);
  const [liveQuizId, setLiveQuizId] = useState<string | null>(null); // Add state for live_quiz_id
  const [liveQuestionNumber, setLiveQuestionNumber] = useState<number | undefined>(undefined); // Add state for the user's own live question number
  const [chatGroupKey, setChatGroupKey] = useState('');
  const [groupsVersion, setGroupsVersion] = useState(0);
  const [liveQuizzes, setLiveQuizzes] = useState<Record<string, string>>({});
  const [teacherGroupKey, setTeacherGroupKey] = useState<string | null>(null);

  return (
    <UserConnectionsContext.Provider value={{ chatGroupKey, setChatGroupKey, groupsVersion, setGroupsVersion, liveQuizzes, setLiveQuizzes, teacherGroupKey, setTeacherGroupKey, userRows, setUserRows, liveQuizId, setLiveQuizId, liveQuestionNumber, setLiveQuestionNumber }}>
      {children}
    </UserConnectionsContext.Provider>
  );
};

// Custom hook to use the context
export const useUserConnections = (): UserConnectionsContextType => {
  const context = useContext(UserConnectionsContext);
  if (!context) {
    throw new Error('useUserConnections must be used within a UserConnectionsProvider');
  }
  return context;
};