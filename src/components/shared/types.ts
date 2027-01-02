

export interface ProcessQuestionAttemptResultsProps {
  assessment_results: QuestionAttemptAssesmentResultsProps,
  quiz_attempt: {
      completed: boolean,
      score: number,
  }
  next_question_id? : number,
  quiz_attempt_has_errors: boolean,
}

export interface QuestionAttemptAssesmentResultsProps {
  answer?: string 
  score: number,
  error_flag: boolean,
  cloze_question_results?: ClozeAnswerResultsProps[] | undefined,
  shadowing_results?: ShadowingQuestionTake | null, // format 9
  phonics_results?: PhonicsQuestionTake | null,     // format 15
  slow_speaking_results?: PhonicsQuestionTake | null, // format 17 (the same shape)
}

// A scored take of a Phonics question (format 15): /api/phonics/assess_question/'s "question_take"
// (with the token), and the submit's phonics_results (with the feedback instead).
export interface PhonicsQuestionTake {
  token?: string,
  points: number,       // 10 when passed, otherwise 0
  max_points: number,
  passed: boolean,
  feedback?: string[],
}

// A scored take of a Shadowing question (format 9): /api/shadowing/assess_question/'s
// "question_take" (with the token), and the submit's shadowing_results (without it).
export interface ShadowingQuestionTake {
  token?: string,
  pct: number,                    // the melody % (or the overall %, see basis)
  basis: 'melody' | 'overall',    // overall when the melody couldn't be measured
  points: number,
  max_points: number,
  passed: boolean,                // any points: under 50% = 0, 50-69% = 5, 70%+ = 10
}

type ClozeAnswerResultsProps = {
  user_answer: string,   
  answer_key: string,
  score: number,
  error_flag: boolean,
  note?: string | null,  // IPA Cloze (16): why a wrong answer couldn't be read, e.g. "i" instead of ɪ
  answers?: string[],    // IPA Cloze (16): every right answer, in today's shorthand ("/pees/")
}

export type CurrentStudentLiveQuestionNumberProps = {
  key: string;
  value: string;
}

export interface ReceivedConnectedUserDataProps { 
  name: string, 
  live_question_number: string | null,
  live_total_score: string | null,
  is_logged_in: string | null,  // note that Redis store doesn't have boolean type, any "boolean" 
  // value is stored as string, so this will have to be converted to Javascript boolean type when used in the frontend
  // such as in ScoreBoard or RedisDataModal components
}

//live_question_retrieved
interface BaseWebSocketMessageProps {
  message_type: 
  "user_disconnected" |
  "chat" |
  "live_image" |
  "live_video" |
  "live_audio" |
  "live_text" |
  "live_score" |
  "live_user_answer" |
  "live_quiz_id" | 
  "live_question_number" | 
  "video_segment_number" |
  "live_quiz_id_and_live_question_number" |
  "student_acknowleged_live_question_number" |
  "live_question_retrieved" | 
  "playground_voice" |
  "force_logout" |
  "student_acknowleged_live_quiz_id" |
  "student_ready_for_question" |
  "disconnect_user" |
  "cache_query_response" | 
  "live_quiz_terminated" |
  "welcome_message" |
  "another_user_joined" |
  "group_changed" |
  "assignment_added" |
  "chat_history" |
  "shadowing_prompt" |
  "shadowing_result" |
  "phonics_prompt" |
  "slow_speaking_prompt" |
  "phonics_result" |
  "ipa_prompt" |
  "ipa_result" |
  "azure_prompt" |
  "azure_result" |
  "REDIS_DATA" |
  "terminate_live_quiz";
  content: any;
  user_name: string;  // identify sender, except for questin_number message where user_name is target user
}

export interface VideoSegment {
  id: number,
  segment_number: number,
  start_time: string,
  end_time: string,
  listening_tip?: string, // the teacher's short hint for this segment; "" = none
  question_ids: string, // comma-separated list of question ids
}

export interface QuizProps {
  id: number,
  name: string,
  quiz_number: number,
  video_url: string,
  video_segments: VideoSegment[],
}

// A single word the teacher marked "to learn", resolved in context by spaCy. `index` is the
// token's position in the tokenized text, so repeated words (e.g. "record" verb vs. noun) stay
// distinct; `pos`/`lemma` disambiguate the meaning for dictionary lookup on the student side.
export interface MarkedWord {
  index: number;
  text: string;
  pos: string;
  lemma: string;
  start: number; // character offset of this token in the text (for inline rendering)
  sense_id?: number; // dictionary sense the teacher associated with this word; card is made from it
}

// The exact shape of a "live_text" message the teacher sends to students — only the fields this
// message uses (unlike the broad WebSocketMessageProps, whose live_quiz_id/live_question_number
// are required). Annotate the teacher's send payload with this to catch drift at compile time.
export interface LiveTextMessage {
  message_type: "live_text";
  content: string;        // the text students display
  user_name: string;      // sender (the teacher)
  marked_words: MarkedWord[]; // words the teacher marked "to learn" (may be empty)
  target_group?: string;  // the group it's for (none given: everybody)
}

export interface WebSocketMessageProps extends BaseWebSocketMessageProps {
  connected_users?: ReceivedConnectedUserDataProps[];
  queried_value?: string; // only for cache_query_response message type
  quiz_name?: string; //
  live_quiz_id: string; // for quiz host to identify which quiz the message is related to, and for students to identify which quiz to join
  live_question_number: string; // for quiz host to identify which question the message is related to, and for students to identify which question to answer
  marked_words?: MarkedWord[]; // for live_text: words the teacher marked as "to learn" (in context)
  target_group?: string; // the group key the message is for (none given: everybody)
  show_listening_tip?: boolean; // video_segment_number: the teacher ticked Show Listening Tip
  max_rewatches?: number; // video_segment_number: how many times students may watch the segment again
  target_users?: string[]; // live_quiz_terminated for one group: the online users in it
  live_quizzes?: Record<string, { live_quiz_id: string; live_question_number: string }>; // welcome_message to the teacher: each group's live quiz
  id?: string; // for chat: server-assigned message id (to de-duplicate against the chat history)
  timestamp?: string; // for chat: when the ws-server received the message (ISO string)
}

export interface QuestionProps {
    id: number,
    quiz_id: number,
    video_segment_id?: number,
    question_number: number,
    content: string,
    content_language: string,
    format: number,
    answer_key: string,
    instructions?: string,
    prompt?: string,
    score: number,
    button_cloze_options?: string,
    hint?: string,
    explanation?: string,
    timeout: number,
    // The question's audio (null if none), played by QuestionAudio; a Shadowing question (format 9) is repeated after it.
    audio?: { id: number, url: string, text: string } | null,
    hide_text?: boolean,   // format 9: hide the sentence until the student's first take; format 16: hide the words (only the boxes)
    scoring_options?: Record<string, unknown> | null, // formats 9, 14, 15 and 17: how the recording is scored (server side)
  }

  export interface QuizAttemptProps {
    id: number,
    quiz_id: number,
    user_name: string,
    score: number,
    created_at: string,
    updated_at: string,
    completion_status: string,
    review_state: boolean,
    assigned?: boolean, // assigned to the student: wrong answers must be redone before it finishes
  }

  export interface QuizAttemptCreatedProps {
    question: QuestionProps,
    question_attempt_id: number,
    created: boolean
    quiz_attempt: QuizAttemptProps,
  }
  
export type RadioProps =
  {
    id: number
    choice_1_text: string
    choice_2_text: string
    choice_3_text: string
    choice_4_text: string
    selected: string
    questionId: number
  }

  export interface InputLetterRef {
    getFillContent: () => string | undefined;
  }

  export interface QuestionAttempResultsProps {
    answer: string | undefined,
    score: number,
    error_flag: boolean,
}
