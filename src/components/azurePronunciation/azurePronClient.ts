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
  // What Azure heard (Django's heard_phonemes / heard_word): each phoneme's top N-best candidate,
  // and the dictionary word said that way (the reference word when as expected; null when no word
  // is said that way). Missing in older results.
  heard_phonemes?: string[];
  heard_word?: string | null;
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

// ---- Live sends to the students (Django's azure_pronunciation_send / _submit) ----

// The assessment settings a send keeps: the students' takes are scored with them.
export interface AzureSendSettings {
  reference_text: string;
  language: string;
  granularity: "Phoneme" | "Word" | "FullText";
  phoneme_alphabet: "IPA" | "SAPI";
  enable_miscue: boolean;
  enable_prosody: boolean;
  nbest_phoneme_count: number;
}

// The content of an "azure_prompt" message: a text for the students to read aloud.
export interface AzurePrompt extends AzureSendSettings {
  azure_id: string;
}

export interface AzureExercise extends AzurePrompt {
  sent_at: string;
}

// A student's take as the teacher sees it (the full result, phonemes included, is in S3).
export interface AzureTake {
  user_name: string;
  azure_id: string;
  attempt: number;
  submitted_at: string;
  recording_s3_key: string;
  score: {
    scores: AzureOverallScores | null;
    recognized_text: string;
    no_speech: boolean;
    duration_ms: number | null;
    words: { word: string; accuracy_score: number | null; error_type: string }[];
  };
}

export async function sendAzureToStudents(settings: AzureSendSettings): Promise<AzureExercise> {
  const form = new FormData();
  form.append("reference_text", settings.reference_text.trim());
  form.append("language", settings.language);
  form.append("granularity", settings.granularity);
  form.append("phoneme_alphabet", settings.phoneme_alphabet);
  form.append("enable_miscue", String(settings.enable_miscue));
  form.append("enable_prosody", String(settings.enable_prosody));
  form.append("nbest_phoneme_count", String(settings.nbest_phoneme_count));
  const res = await api.post<AzureExercise>("/api/azure-pronunciation/send/", form);
  return res.data;
}

// A student's take: scored by Django with the sent settings, saved, and sent to the teacher.
export async function submitAzureTake(
  prompt: AzurePrompt,
  wav: Blob,
): Promise<{ take: AzureTake; result: AzurePronunciationResult }> {
  const form = new FormData();
  form.append("azure_id", prompt.azure_id);
  form.append("recorded_file", wav, "recording.wav");
  const res = await api.post<{ take: AzureTake; result: AzurePronunciationResult }>(
    "/api/azure-pronunciation/submit/",
    form,
    { timeout: 65_000 },
  );
  return res.data;
}

export async function loadAzureResults(
  azureId?: string,
): Promise<{ exercise: AzureExercise | null; results: AzureTake[] }> {
  const res = await api.get("/api/azure-pronunciation/results/", {
    params: azureId ? { azure_id: azureId } : {},
  });
  return res.data;
}

export async function loadAzureRecording(take: AzureTake): Promise<string> {
  const res = await api.get("/api/azure-pronunciation/recording/", {
    params: { azure_id: take.azure_id, user_name: take.user_name },
    responseType: "blob",
  });
  return URL.createObjectURL(res.data as Blob);
}
