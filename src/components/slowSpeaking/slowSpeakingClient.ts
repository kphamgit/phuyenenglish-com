import api from "../../api";
import { fetchPhonicsPronounce } from "../phonics/phonicsClient";

// Slow Speaking (teacher: Speaking → Slow Speaking): a short sentence ("He is happy") said word by
// word, a pause after every word. Django's /api/slow_speaking/* has VoiceAnalyzer check the target
// sounds at the ends of the words (/s/, /z/, /ʃ/) and the breaks between the words.

// The target sounds offered, as word endings (VoiceAnalyzer's SLOW_TARGET_SOUNDS).
export const SLOW_TARGET_SOUNDS = ["s", "z", "ʃ"] as const;
export const SLOW_MAX_TARGET_SOUNDS = 2;

// GET /api/slow_speaking/sounds/: the target sounds that end a word of the sentence.
export interface SlowSpeakingSounds {
  sentence: string; // as it will be sent: the words, without the final . ! ?
  words: { word: string; phonemes: string[] }[];
  sounds: { ipa: string; hint: string | null; words: string[] }[];
  max_words: number;
}

// The content of a "slow_speaking_prompt" message (and what /send/ returns).
export interface SlowSpeakingPrompt {
  exercise_id: string;
  sentence: string;
  words: string[];
  target_sound: string; // "z", or two: "s,z"
  // The pairs to say apart: each break's index, the word it follows (0 = after the first word).
  // Missing on exercises sent before target breaks: every pair.
  target_breaks?: number[];
  normalize: boolean; // the take is raised to full volume before it's scored
  listen_first: boolean; // the student gets a Play button: the words one by one, as a model
}

export interface SlowSpeakingExercise extends SlowSpeakingPrompt {
  sent_at: string;
}

// One word of a verdict (the Phonics question scorer's item). counts false: practice (it doesn't
// end with a target sound).
export interface SlowSpeakingWord {
  index: number;
  target: string;
  counts: boolean;
  passed: boolean;
  missing: boolean;
  tip: string | null;
  target_sound?: string | null;
  target_heard?: string | null; // the target, another sound ("s" for a /z/), "" (dropped)
  model_heard?: string | null;
  start_ms?: number;
  end_ms?: number;
  target_span_ms?: [number, number] | null;
}

// A break between two words: separated (a clear pause), joined (run together), null (can't tell).
export interface SlowSpeakingBreak {
  index: number; // between words index and index + 1
  pair: string;
  word1: string;
  word2: string;
  counts?: boolean; // false: not a target break (measured, not scored); missing on older verdicts: counts
  verdict: "separated" | "joined" | null;
  separated: boolean | null;
  break_ms: number | null;
  feedback: string;
}

// VoiceAnalyzer's verdict (POST /api/slow_speaking/attempt/).
export interface SlowSpeakingResult {
  drill_type: "slow_speaking";
  sentence: string;
  target_sound: string | null;
  passed: boolean;
  words_passed: boolean;
  breaks_passed: boolean | null; // null: the breaks couldn't be checked
  breaks_error: string | null;
  min_break_ms: number;
  target_breaks?: number[] | null; // null: every break counts
  items: SlowSpeakingWord[];
  breaks: SlowSpeakingBreak[];
  feedback: string[];
}

// A student's handed-in take, as the teacher gets it ("phonics_result" with kind "slow_speaking").
export interface SlowSpeakingTake {
  kind: "slow_speaking";
  user_name: string;
  exercise_id: string;
  attempt: number;
  submitted_at: string;
  recording_s3_key: string;
  score: {
    passed: boolean;
    words_passed: boolean;
    breaks_passed: boolean | null;
    feedback: string[];
    words: { target: string; counts: boolean; passed: boolean; missing: boolean; target_heard?: string; target_sound?: string }[];
    breaks: { pair: string; verdict: "separated" | "joined" | null; break_ms: number | null; counts?: boolean }[];
  } | null;
}

export const isSlowSpeakingTake = (content: unknown): content is SlowSpeakingTake =>
  !!content && (content as { kind?: unknown }).kind === "slow_speaking";

// Whether the break after word `index` is one of the pairs to say apart (no choice: every one).
export const isTargetBreak = (targetBreaks: number[] | null | undefined, index: number): boolean =>
  !targetBreaks || targetBreaks.includes(index);

// "/s/ and /z/".
export const targetSoundsText = (targetSound: string | null | undefined): string =>
  (targetSound ?? "").split(",").map((s) => s.trim()).filter(Boolean).map((s) => `/${s}/`).join(" and ");

const errorMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { error?: string } } }).response?.data?.error ?? fallback;

// Teacher only. Rejects with the server's message (a sentence it can't use, say).
export async function fetchSlowSpeakingSounds(sentence: string): Promise<SlowSpeakingSounds> {
  try {
    const res = await api.get<SlowSpeakingSounds>("/api/slow_speaking/sounds/", { params: { sentence } });
    return res.data;
  } catch (err) {
    throw new Error(errorMessage(err, "Can’t reach the analysis server, so the sentence can’t be checked right now."));
  }
}

export async function sendSlowSpeaking(
  sentence: string,
  targetSound: string,
  targetBreaks: number[],
  normalize: boolean,
  listenFirst: boolean,
): Promise<SlowSpeakingPrompt> {
  const res = await api.post<SlowSpeakingPrompt>("/api/slow_speaking/send/", {
    sentence,
    target_sound: targetSound,
    target_breaks: targetBreaks,
    normalize,
    listen_first: listenFirst,
  });
  return res.data;
}

// A student scores a take of the sent exercise.
export async function scoreSlowSpeaking(wav: Blob, target: { exerciseId: string }): Promise<SlowSpeakingResult> {
  const form = new FormData();
  form.append("audio", wav, "recording.wav");
  form.append("exercise_id", target.exerciseId);
  try {
    const res = await api.post<SlowSpeakingResult>("/api/slow_speaking/attempt/", form);
    return res.data;
  } catch (err) {
    throw new Error(errorMessage(err, "Scoring your recording failed. Please try again."));
  }
}

export async function submitSlowSpeakingTake(
  prompt: SlowSpeakingPrompt,
  wav: Blob,
  result: SlowSpeakingResult | null,
): Promise<SlowSpeakingTake> {
  const form = new FormData();
  form.append("exercise_id", prompt.exercise_id);
  form.append("recorded_file", wav, "recording.wav");
  if (result) form.append("result", JSON.stringify(result));
  try {
    const res = await api.post<SlowSpeakingTake>("/api/slow_speaking/submit/", form);
    return res.data;
  } catch (err) {
    throw new Error(errorMessage(err, "Submitting your recording failed. Please try again."));
  }
}

// Teacher only: the latest exercise (or `exerciseId`) and each student's latest take.
export async function loadSlowSpeakingResults(
  exerciseId?: string,
): Promise<{ exercise: SlowSpeakingExercise | null; results: SlowSpeakingTake[] }> {
  const res = await api.get("/api/slow_speaking/results/", { params: exerciseId ? { exercise_id: exerciseId } : {} });
  return res.data;
}

// Teacher only: a student's latest handed-in recording, as a URL the player can use.
export async function loadSlowSpeakingRecording(take: SlowSpeakingTake): Promise<string> {
  const res = await api.get("/api/slow_speaking/recording/", {
    params: { exercise_id: take.exercise_id, user_name: take.user_name },
    responseType: "blob",
  });
  return URL.createObjectURL(res.data as Blob);
}

// ---- The model: the sentence's words one by one, a pause between them ----

// The pause between two words of the model: longer than the break the check asks for.
export const MODEL_GAP_MS = 600;

// Each word's clip (Django's /api/phonics/pronounce/, mode "word" so "a" and "I" are words, not
// letter sounds), fetched once per word into `cache` (blob urls: the caller revokes them).
export async function loadWordClips(words: string[], cache: Map<string, string>): Promise<void> {
  const missing = [...new Set(words.map((w) => w.toLowerCase()))].filter((w) => !cache.has(w));
  const results = await Promise.allSettled(
    missing.map(async (w) => {
      const { blob } = await fetchPhonicsPronounce(w, "word");
      cache.set(w, URL.createObjectURL(blob));
    }),
  );
  const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failed) throw failed.reason;
}

const playUrl = (url: string) =>
  new Promise<void>((resolve) => {
    const audio = new Audio(url);
    audio.onended = () => resolve();
    audio.onerror = () => resolve();
    audio.play().catch(() => resolve());
  });

export async function playWords(words: string[], cache: Map<string, string>): Promise<void> {
  for (const [i, w] of words.entries()) {
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, MODEL_GAP_MS));
    const url = cache.get(w.toLowerCase());
    if (url) await playUrl(url);
  }
}
