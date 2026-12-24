import api from "../../api";
import type {
  ConsonantCheckDiagnostics,
  PhonicsSingleResult,
  WordStressDiagnostics,
} from "../phonics/phonicsClient";

export interface IpaConfigResponse {
  aliases: Record<string, string>;
  slug_map: Record<string, string>;
  clips_manifest_count: number;
  available_clips: string[];
}

export interface IpaPreviewItem {
  raw_text: string;
  display_text: string;
  canonical_ipa: string;
  phonemes: string[];
  stressed_syllable_index: number | null;
  syllable_count: number;
  is_single_sound: boolean;
  hints: Array<{ ipa: string; hint: string }>;
}

export interface IpaPreviewResponse {
  target: string;
  items: IpaPreviewItem[];
  // The default coaching video from PhonicsAnalyser's assets/ipa/videos.json: the one URL shared
  // by the items that have one; null when none (missing from older servers).
  video_url?: string | null;
}

export interface IpaOccurrenceScore {
  index: number;
  target: string;
  canonical_ipa: string;
  phonemes: string[];
  mode: "ipa";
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
  counts?: boolean; // with a target sound: false for an item without it (practice, not counted)
  result: PhonicsSingleResult | null;
}

export interface IpaDrillResult {
  drill_type?: "ipa";
  target: string;
  items: string[];
  canonical_items: string[];
  mode: "ipa";
  expected_count: number | null;
  detected_count: number;
  passed_count: number;
  overall_score: number;
  grade: string;
  occurrences: IpaOccurrenceScore[];
  feedback: string[];
  warnings: string[];
  audio_duration_ms: number;
  model_id: string;
  // The sound judged (the exercise's target sound): each counted item's score is that sound's.
  target_sound?: string | null;
}

export interface IpaPrompt {
  ipa_id: string;
  target: string;
  items: string[];
  canonical_items: string[];
  show_ipa: boolean;
  video_id?: string | null;
  // The teacher's "Target sound" (a vowel or a consonant of the items, e.g. "iː"): only that sound
  // is judged, and items without it are practice. Null/missing: every sound judged.
  target_sound?: string | null;
  // The teacher's "Normalize volume": the students' takes are raised to full volume before they're
  // scored (missing: off, as before).
  normalize?: boolean;
}

export interface IpaExercise extends IpaPrompt {
  sent_at: string;
}

export interface IpaTake {
  user_name: string;
  ipa_id: string;
  attempt: number;
  submitted_at: string;
  recording_s3_key: string;
  score: {
    overall_score: number;
    grade: string;
    feedback: string[];
    sounds: { target: string; score: number | null; grade: string; missing: boolean; counts?: boolean }[];
    target_sound?: string;
  } | null;
}

export async function fetchIpaConfig(): Promise<IpaConfigResponse> {
  const res = await api.get<IpaConfigResponse>("/api/ipa/config/");
  return res.data;
}

export async function fetchIpaPreview(target: string): Promise<IpaPreviewResponse> {
  const res = await api.get<IpaPreviewResponse>("/api/ipa/preview/", {
    params: { target },
  });
  return res.data;
}

export async function fetchIpaPronounce(
  target: string,
  refresh = false,
): Promise<{ blob: Blob; source: string; contentType: string }> {
  const res = await api.get<Blob>("/api/ipa/pronounce/", {
    params: refresh ? { target, refresh: "1" } : { target },
    responseType: "blob",
  });
  const source = String(res.headers["x-audio-source"] || "server");
  const contentType = String(res.headers["content-type"] || res.data.type || "audio/wav");
  return { blob: res.data, source, contentType };
}

export async function submitIpaAttempt(
  audio: Blob,
  target: string,
  expectedCount?: number,
  targetSound?: string | null,
): Promise<IpaDrillResult> {
  const form = new FormData();
  form.append("audio", audio, "recording.wav");
  form.append("target", target);
  if (targetSound) form.append("target_sound", targetSound);
  if (typeof expectedCount === "number") {
    form.append("expected_count", String(expectedCount));
  }
  const res = await api.post<IpaDrillResult>("/api/ipa/attempt/", form, {
    timeout: 65_000,
  });
  return res.data;
}

export async function sendIpaToStudents(
  target: string,
  showIpa = true,
  videoUrl = "",
  targetSound = "",
  normalize = false,
): Promise<IpaPrompt> {
  const res = await api.post<IpaPrompt>("/api/ipa/send/", {
    target: target.trim(),
    show_ipa: showIpa,
    video_url: videoUrl.trim(),
    target_sound: targetSound,
    normalize,
  });
  return res.data;
}

export async function submitIpaTake(
  prompt: IpaPrompt,
  wav: Blob,
  result: IpaDrillResult | null,
): Promise<IpaTake> {
  const form = new FormData();
  form.append("ipa_id", prompt.ipa_id);
  form.append("recorded_file", wav, "recording.wav");
  if (result) form.append("result", JSON.stringify(result));
  const res = await api.post<IpaTake>("/api/ipa/submit/", form);
  return res.data;
}

export async function loadIpaResults(
  ipaId?: string,
): Promise<{ exercise: IpaExercise | null; results: IpaTake[] }> {
  const res = await api.get("/api/ipa/results/", {
    params: ipaId ? { ipa_id: ipaId } : {},
  });
  return res.data;
}

export async function loadIpaRecording(take: IpaTake): Promise<string> {
  const res = await api.get("/api/ipa/recording/", {
    params: { ipa_id: take.ipa_id, user_name: take.user_name },
    responseType: "blob",
  });
  return URL.createObjectURL(res.data as Blob);
}

const playUrl = (url: string) =>
  new Promise<void>((resolve) => {
    const audio = new Audio(url);
    audio.onended = () => resolve();
    audio.onerror = () => resolve();
    audio.play().catch(() => resolve());
  });

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function loadIpaItems(
  items: string[],
  cache: Map<string, string>,
): Promise<void> {
  const unique = [...new Set(items.map((it) => it.trim()).filter(Boolean))];
  const missing = unique.filter((it) => !cache.has(it));
  const results = await Promise.allSettled(
    missing.map(async (it) => {
      const { blob } = await fetchIpaPronounce(it);
      cache.set(it, URL.createObjectURL(blob));
    }),
  );
  const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failed) throw failed.reason;
}

export async function playIpaItems(
  items: string[],
  cache: Map<string, string>,
  gapMs = 550,
): Promise<void> {
  for (const [i, it] of items.entries()) {
    if (i > 0) await pause(gapMs);
    const url = cache.get(it.trim());
    if (url) await playUrl(url);
  }
}

// Teacher only: keeps a "Test it myself" take for regression tests (Django's /api/ipa/save_test/,
// run with `manage.py ipa_regression`): the recording and what the app said, as scored, plus how
// the teacher said each item (`expected`, index -> right or wrong on purpose) and a note.
/** Where a saved IPA test went (S3 bucket and keys), shown to the teacher after saving. */
export type SavedIpaTest = {
  key: string;
  saved_at: string;
  bucket: string;
  recording: string; // the WAV's S3 key
  record: string; // the JSON's S3 key: target, target sound, the app's result, your verdicts, note
  expected_count: number;
};

export async function saveIpaTest(params: {
  wav: Blob;
  target: string;
  targetSound: string | null;
  result: IpaDrillResult;
  expected: { index: number; said_correctly: boolean }[];
  note: string;
}): Promise<SavedIpaTest> {
  const form = new FormData();
  form.append("recorded_file", params.wav, "recording.wav");
  form.append("target", params.target);
  if (params.targetSound) form.append("target_sound", params.targetSound);
  form.append("result", JSON.stringify(params.result));
  form.append("expected", JSON.stringify(params.expected));
  form.append("note", params.note);
  const res = await api.post<SavedIpaTest>("/api/ipa/save_test/", form);
  return res.data;
}
