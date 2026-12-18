import api from "../api";

// Through `api`, so an expired access token is renewed and the request retried (src/api.tsx).
const fetchQuizQuestions = async (quiz_id: string): Promise<any> => {
  try {
    const res = await api.get(`/api/quizzes/${quiz_id}/questions`);
    return res.data;
  } catch (error) {
    console.error("Fetch error:", error);
    throw error; // Re-throw the error to be handled by the caller
  }
};

export default fetchQuizQuestions;
