import api from "../api";

// Through `api`, so an expired access token is renewed and the request retried (src/api.tsx).
export const fetchQuizAttempt = async (quiz_id: string, user_id: string): Promise<any> => {
  try {
    const res = await api.post(`/api/quiz_attempts/${quiz_id}/`, { user_id });
    return res.data;
  } catch (error) {
    console.error("Fetch error:", error);
    throw error; // Re-throw the error to be handled by the caller
  }
};
