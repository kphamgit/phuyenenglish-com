import api from "../../api";

export interface AzurePronunciationStatus {
  configured: boolean;
  region: string | null;
}

export interface AzureNBestPhoneme {
  phoneme: string;
  score: number | null;
}

export interface AzurePhonemeResult {
  phoneme: string;
  accuracy_score: number | null;
  offset_ms: number | null;
  duration_ms: number | null;
  nbest: AzureNBestPhoneme[];
}

export interface AzureSyllableResult {
  syllable: string;
  grapheme: string;
  accuracy_score: number | null;
  offset_ms: number | null;
  duration_ms: number | null;
}

export interface AzureWordResult {
  word: string;
  accuracy_score: number | null;
  error_type: string;
  prosody_errors: string[];
  offset_ms: number | null;
  duration_ms: number | null;
  syllables: AzureSyllableResult[];
  phonemes: AzurePhonemeResult[];
}

export interface AzureOverallScores {
  pronunciation: number | null;
  accuracy: number | null;
  fluency: number | null;
  prosody: number | null;
  completeness: number | null;
}

export interface AzurePronunciationResult {
  reference_text: string;
  recognized_text: string;
  language: string;
  region: string;
  granularity: "Phoneme" | "Word" | "FullText";
  phoneme_alphabet: "IPA" | "SAPI";
  enable_miscue: boolean;
  enable_prosody: boolean;
  duration_ms: number | null;
  no_speech: boolean;
  scores: AzureOverallScores | null;
  words: AzureWordResult[];
  raw: unknown;
}

export interface AssessAzurePronunciationParams {
  audio: Blob;
  referenceText: string;
  language: string;
  granularity: "Phoneme" | "Word" | "FullText";
  phonemeAlphabet: "IPA" | "SAPI";
  enableMiscue: boolean;
  enableProsody: boolean;
  nbestPhonemeCount?: number;
}

export async function fetchAzurePronunciationStatus(): Promise<AzurePronunciationStatus> {
  const res = await api.get<AzurePronunciationStatus>("/api/azure-pronunciation/status/");
  return res.data;
}

export async function assessAzurePronunciation(
  params: AssessAzurePronunciationParams,
): Promise<AzurePronunciationResult> {
  const form = new FormData();
  form.append("audio", params.audio, "recording.wav");
  form.append("reference_text", params.referenceText);
  form.append("language", params.language);
  form.append("granularity", params.granularity);
  form.append("phoneme_alphabet", params.phonemeAlphabet);
  form.append("enable_miscue", String(params.enableMiscue));
  form.append("enable_prosody", String(params.enableProsody));
  form.append("nbest_phoneme_count", String(params.nbestPhonemeCount ?? 5));

  const res = await api.post<AzurePronunciationResult>(
    "/api/azure-pronunciation/assess/",
    form,
    { timeout: 65_000 },
  );
  return res.data;
}
