import api from "../../api";

// "question": a sent exercise with a target sound, scored as a Phonics quiz question (Django's
// question_as_drill: pass/fail per word, only the target sound decides).
export type PhonicsDrillType = "single" | "repeat" | "word_drill" | "voiceless" | "voiceless_repeat" | "question" | "viet_clipped";
export type PhonicsSingleMode = "auto" | "letter" | "word" | "letter_name";
export type PhonicsPronounceMode = PhonicsSingleMode | "voiceless" | "viet" | "viet_clipped";

/**
 * Raw microphone constraints required for accurate phonics & voiceless scoring.
 * Browser AGC/NS/AEC either boost room hum between air puffs or suppress soft
 * voiceless bursts (/p/, /t/, /k/, /f/, /s/, /sh/, /ch/, /th/).
 * (Matches `useRecorder` in `src/components/shadowing/useRecorder.ts`.)
 */
export const PHONICS_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  autoGainControl: false,
  noiseSuppression: false,
  echoCancellation: false,
};

export function requestPhonicsMicrophone(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({ audio: PHONICS_AUDIO_CONSTRAINTS });
}

export interface PhonicsPhonemeScore {
  phoneme: string;
  hint: string;
  score: number;
  status: string;
  gop: number;
  target_prob: number;
  start_ms: number;
  end_ms: number;
  heard_instead: string | null;
  feedback: string | null;
}

export interface PhonicsDiagnostics {
  letter: string;
  purity_score: number;
  length_score: number;
  penalty_points: number;
  heavy_vowel_detected: boolean;
  vietnamese_habit_detected: boolean;
  student_core_ms: number;
  student_vowel_ms: number;
  student_sustained_loud_ms: number;
  reference_core_ms: number;
  reference_vowel_ms: number;
  reference_sustained_loud_ms: number;
  reference_clip: string | null;
  duration_ratio: number;
  coaching_tip: string | null;
}

export interface PhonicsGuardEvaluation {
  guard_target: string;
  guard_phoneme: string;
  triggered: boolean;
  target_similarity: number | null;
  guard_similarity: number | null;
  target_max_prob: number;
  guard_max_prob: number;
  reason: string | null;
}

export interface PhonicsSingleResult {
  drill_type?: "single";
  target: string;
  normalized_target: string;
  mode: "word" | "letter" | "letter_name";
  is_monosyllable: boolean;
  overall_score: number;
  grade: string;
  target_phonemes: string[];
  heard_phonemes: string[];
  phoneme_scores: PhonicsPhonemeScore[];
  phonics_diagnostics?: PhonicsDiagnostics | null;
  guard_against?: string[];
  guarded_confusion_detected?: boolean;
  guard_results?: PhonicsGuardEvaluation[];
  feedback: string[];
  warnings: string[];
  audio_duration_ms: number;
  model_id: string;
}

export interface PhonicsOccurrenceScore {
  index: number;
  target: string;
  mode: string;
  start_ms: number;
  end_ms: number;
  duration_ms: number;
  score: number;
  grade: string;
  heard_phonemes: string[];
  purity_score: number | null;
  vietnamese_habit_detected: boolean;
  guarded_confusion_detected?: boolean;
  feedback: string[];
  missing?: boolean;
  result: PhonicsSingleResult | VoicelessSingleResult | null;
}

export interface PhonicsRepeatResult {
  drill_type?: "repeat";
  target: string;
  letter: string;
  items: string[];
  expected_count: number | null;
  detected_count: number;
  passed_count?: number;
  overall_score: number;
  grade: string;
  occurrences: PhonicsOccurrenceScore[];
  feedback: string[];
  warnings: string[];
  audio_duration_ms: number;
  model_id: string;
  guard_against?: string[];
  guarded_confusion_count?: number;
}

export interface VoicelessDiagnostics {
  target: string;
  voiceless_purity_score: number;
  penalty_points: number;
  throat_vibration_detected: boolean;
  semi_aspirated_detected: boolean;
  heavy_vowel_detected: boolean;
  voiced_ms: number;
  strong_voiced_ms: number;
  voiced_ratio: number;
  active_duration_ms: number;
  effective_energy_ms: number;
  spectral_centroid_hz: number;
  high_energy_ratio: number;
  low_energy_ratio: number;
  reference_clip: string | null;
  spectral_similarity?: number | null;
  coaching_tip: string | null;
}

export interface VoicelessSingleResult {
  drill_type?: "voiceless";
  target: string;
  normalized_target: string;
  mode: "voiceless";
  overall_score: number;
  grade: string;
  articulation_score: number;
  voiceless_purity_score: number;
  target_phoneme: string;
  heard_phonemes: string[];
  voiceless_diagnostics: VoicelessDiagnostics;
  feedback: string[];
  warnings: string[];
  audio_duration_ms: number;
  model_id: string;
}

export interface VoicelessOccurrenceScore {
  index: number;
  target: string;
  start_ms: number;
  end_ms: number;
  duration_ms: number;
  score: number;
  grade: string;
  articulation_score: number;
  voiceless_purity_score: number;
  throat_vibration_detected: boolean;
  semi_aspirated_detected: boolean;
  heard_phonemes: string[];
  feedback: string[];
  missing?: boolean;
  result: VoicelessSingleResult | null;
}

export interface VoicelessRepeatResult {
  drill_type?: "voiceless_repeat";
  target: string;
  items: string[];
  mode: "voiceless";
  expected_count: number | null;
  detected_count: number;
  passed_count: number;
  overall_score: number;
  grade: string;
  occurrences: VoicelessOccurrenceScore[];
  feedback: string[];
  warnings: string[];
  audio_duration_ms: number;
  model_id: string;
}

export interface WordStressDiagnostics {
  syllable_count: number;
  expected_stress_index: number;
  detected_stress_index: number;
  stress_correct: boolean;
  stress_score: number;
  penalty_points: number;
  syllable_rms_db: number[];
  syllable_durations_ms: number[];
  syllable_f0_hz: Array<number | null>;
  coaching_tip: string | null;
}

export interface ConsonantCheckDiagnostics {
  phoneme: string;
  position: "final" | "linking";
  status: "good" | "devoiced" | "dropped" | "weak";
  voiceless_counterpart: string | null;
  target_prob: number;
  counterpart_prob: number | null;
  acoustic_voiced_ratio: number | null;
  penalty_points: number;
  coaching_tip: string | null;
}

export interface WordOccurrenceScore {
  index: number;
  target: string;
  mode: "word";
  start_ms: number;
  end_ms: number;
  duration_ms: number;
  score: number;
  grade: string;
  heard_phonemes: string[];
  vowel_score: number | null;
  consonant_checks: ConsonantCheckDiagnostics[];
  stress_diagnostics: WordStressDiagnostics | null;
  feedback: string[];
  missing?: boolean;
  result: PhonicsSingleResult | null;
}

export interface WordDrillResult {
  drill_type?: "word_drill";
  target: string;
  items: string[];
  mode: "word_drill";
  expected_count: number | null;
  detected_count: number;
  passed_count: number;
  overall_score: number;
  grade: string;
  occurrences: WordOccurrenceScore[];
  feedback: string[];
  warnings: string[];
  audio_duration_ms: number;
  model_id: string;
  guard_against?: string[];
}

// One item of a question result. `counts` false: practice (a letter, or a word without the target
// sound), not judged.
export interface QuestionOccurrence {
  index: number;
  target: string;
  score: number;
  grade: "Practice" | "Missing" | "Passed" | "Failed";
  missing: boolean;
  counts: boolean;
  passed: boolean;
  heard_phonemes: string[];
  // The target sound's verdict, and what was heard for it: the target itself ("z"), its voiceless
  // counterpart ("s", devoiced), "" (dropped), null/missing (not judged, or older replies).
  target_status?: "good" | "unclear" | "devoiced" | "voiced" | "dropped" | "substituted" | null;
  target_heard?: string | null;
  // A hint: the speech model heard a different sound altogether in its place (e.g. "ð" for "z").
  model_heard?: string | null;
  // Where the target sound is in the recording, [start, end] ms (rough): for the waveform.
  target_span_ms?: [number, number] | null;
  // The word's own target sound, which the target_* fields are about (missing in older replies: the
  // take's target_sound), and its verdict per target sound (a word may have both of two).
  target_sound?: string | null;
  targets?: TargetSoundVerdict[];
  start_ms: number;
  end_ms: number;
  feedback: string[];
}

export interface TargetSoundVerdict {
  sound: string;
  passed: boolean;
  status: QuestionOccurrence["target_status"];
  heard: string | null;
  model_heard: string | null;
  span_ms: [number, number] | null;
}

// PhonicsAnalyser's question result with the drills' fields added by Django: overall_score is the
// share of the counted words that passed, grade "Passed" or "Try Again".
export interface QuestionDrillResult {
  drill_type: "question";
  target: string;
  target_sound: string; // one IPA consonant ("z"), or two comma-separated ("s,z"): see targetSoundList
  passed: boolean;
  counted: number;
  passed_count: number;
  expected_count: number;
  detected_count: number;
  overall_score: number;
  grade: string;
  occurrences: QuestionOccurrence[];
  feedback: string[];
  warnings?: string[];
  audio_duration_ms: number;
  model_id: string;
}

// A take of Vietnamese letters clipped to a schwa ("tờ, bờ" sent as "t, b"), scored against
// PhonicsAnalyser's letters/viet/clipped_to_schwa/ (viet_clipped_scorer): the clip score puts each
// letter's vowel length and energy between the clipped recording (100) and the normal one (0),
// and a clearly different consonant caps it.
export interface VietClippedOccurrence {
  index: number;
  target: string;
  score: number;
  grade: string;
  clip_score: number | null;
  consonant_ok: boolean;
  sounds_like: string | null;
  target_similarity: number | null;
  vowel_ms: number | null;
  energy_ms: number | null;
  reference_vowel_ms: number;
  reference_energy_ms: number;
  normal_vowel_ms: number;
  normal_energy_ms: number;
  feedback: string[];
  start_ms: number;
  end_ms: number;
  missing: boolean;
}

export interface VietClippedResult {
  drill_type: "viet_clipped";
  target: string;
  items: string[];
  overall_score: number;
  grade: string;
  detected_count: number;
  occurrences: VietClippedOccurrence[];
  feedback: string[];
  audio_duration_ms: number;
  warnings?: string[];
}

export type PhonicsAttemptResult =
  | PhonicsSingleResult
  | PhonicsRepeatResult
  | WordDrillResult
  | VoicelessSingleResult
  | VoicelessRepeatResult
  | QuestionDrillResult
  | VietClippedResult;

export interface PhonicsPhonemesResponse {
  target: string;
  mode: "word" | "letter" | "letter_name";
  syllable_count: number;
  is_monosyllable: boolean;
  example_word?: string | null;
  phonemes: Array<{ ipa: string; hint: string }>;
  warnings: string[];
}

export interface PhonicsHealthResponse {
  status: string;
  model_id: string;
  model_loaded: boolean;
  espeak_available: boolean;
  ffmpeg_available: boolean;
  custom_phonics_count: number;
  custom_phonics_letters: string[];
  voiceless_clips_count: number;
  voiceless_clips: string[];
}

export interface PhonicsVideosMap {
  voiced: Record<string, string>;
  voiceless: Record<string, string>;
}

export interface SubmitPhonicsAttemptParams {
  audio: Blob;
  target: string;
  drillType?: PhonicsDrillType;
  mode?: PhonicsSingleMode;
  expectedCount?: number;
  guardAgainst?: string;
  targetSound?: string; // drillType "question" only
  filename?: string;
}

/**
 * Submit a phonics recording to Django's unified `/api/phonics/attempt/` endpoint.
 */
export async function submitPhonicsAttempt<T extends PhonicsAttemptResult = PhonicsAttemptResult>(
  params: SubmitPhonicsAttemptParams,
): Promise<T> {
  const form = new FormData();
  form.append("audio", params.audio, params.filename || "recording.wav");
  form.append("target", params.target);
  form.append("drill_type", params.drillType || "single");
  if (params.mode) {
    form.append("mode", params.mode);
  }
  if (typeof params.expectedCount === "number") {
    form.append("expected_count", String(params.expectedCount));
  }
  if (params.guardAgainst && params.guardAgainst.trim()) {
    form.append("guard_against", params.guardAgainst.trim());
  }
  if (params.targetSound) {
    form.append("target_sound", params.targetSound);
  }

  const res = await api.post<T>("/api/phonics/attempt/", form, {
    timeout: 65_000,
  });
  return res.data;
}

export async function fetchPhonicsPronounce(
  target: string,
  mode: PhonicsPronounceMode = "auto",
  refresh = false,
): Promise<{ blob: Blob; source: string; contentType: string }> {
  const res = await api.get<Blob>("/api/phonics/pronounce/", {
    params: refresh ? { target, mode, refresh: "1" } : { target, mode },
    responseType: "blob",
  });
  const source = String(res.headers["x-audio-source"] || "server");
  const contentType = String(res.headers["content-type"] || res.data.type || "audio/wav");
  return { blob: res.data, source, contentType };
}

export async function fetchPhonicsPhonemes(
  target: string,
  mode: PhonicsSingleMode = "auto",
): Promise<PhonicsPhonemesResponse> {
  const res = await api.get<PhonicsPhonemesResponse>("/api/phonics/phonemes/", {
    params: { target, mode },
  });
  return res.data;
}

export async function fetchPhonicsHealth(): Promise<PhonicsHealthResponse> {
  const res = await api.get<PhonicsHealthResponse>("/api/phonics/health/");
  return res.data;
}

export async function fetchPhonicsVideos(): Promise<PhonicsVideosMap> {
  const res = await api.get<PhonicsVideosMap>("/api/phonics/videos/");
  return res.data;
}
