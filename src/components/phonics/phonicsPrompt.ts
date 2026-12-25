import api from "../../api";
import {
  submitPhonicsAttempt,
  type PhonicsAttemptResult,
  type PhonicsDrillType,
  type PhonicsOccurrenceScore,
  type PhonicsPronounceMode,
  type WordOccurrenceScore,
} from "./phonicsClient";

const PHONICS_DIGRAPHS = new Set(["ch", "sh", "th", "ng", "wh", "ph", "ck", "qu"]);
const isLetterOrDigraph = (item: string): boolean => /^[a-z]$/.test(item) || PHONICS_DIGRAPHS.has(item);

// Letters, digraphs or words the teacher sends from the Phonics tab for the students to listen to
// and repeat. Django's /api/phonics/send/ publishes a "phonics_prompt" message (the ws-server
// broadcasts it); each student then fetches the sounds from /api/phonics/pronounce/.
//
// The dropdown sets the default voicing of every item, except items ending in "-" (VOICELESS_MARKER),
// which are voiceless: "s-, s-, miss" with "Standard (letters & words)" plays a voiceless s twice,
// then the word "miss". A "-" inside an item is part of it: "sờ-v" is a custom sound
// (PhonicsAnalyser's assets/phonics/words/custom_phonemes.json and sờ-v.wav).

export type PhonicsDropdownVoice = "voiced_english" | "voiced_vietnamese";
// "vietnamese_clipped": a Vietnamese letter typed as it is said, with "ờ" ("tờ", "chờ"), played from
// PhonicsAnalyser's letters/viet/clipped_to_schwa/ (t.wav, ch.wav) (Vietnamese Phonics, play only).
export type PhonicsVoice = "voiceless" | "vietnamese_clipped" | PhonicsDropdownVoice;

export const VOICELESS_MARKER = "-";

// Vietnamese Phonics: the schwa a letter is said with ("tờ" = t + ờ). It is not part of the file name:
// "tờ" plays letters/viet/clipped_to_schwa/t.wav. (letters/viet/normal/ isn't used for now.)
export const VIET_SCHWA = "ờ";
// English Phonics: the voiceless letters and digraphs play voiceless (air only) as typed, "s" and
// "th" included (Django's _AUTO_VOICELESS). A voiced s is typed "z"; a voiced th (as in "this") is
// typed "TH", in capitals (VOICED_TH). The "-" marker is still read, but no longer needed.
export const AUTO_VOICELESS = new Set(["p", "t", "c", "k", "ck", "ch", "f", "ph", "s", "sh", "th", "h"]);
export const VOICED_TH = "TH";

// An item's voicing from how it was typed (`typed`: case kept, without the "-"). English: voiceless
// when marked, or when it is a voiceless letter other than "TH". Otherwise the tab's voicing.
export const itemVoiceFor = (typed: string, marked: boolean, voice: PhonicsVoice): PhonicsVoice => {
  if (marked) return "voiceless";
  if (voice !== "voiced_english" || typed === VOICED_TH) return voice;
  return AUTO_VOICELESS.has(typed.toLowerCase()) ? "voiceless" : voice;
};

// An item as the teacher would type it: "TH" for a voiced th, "tờ" for a Vietnamese letter, "-" only
// where it is still needed.
export const writtenItem = (item: string, itemVoice: PhonicsVoice, voice: PhonicsVoice): string => {
  if (voice === "voiced_english" && item === "th" && itemVoice !== "voiceless") return VOICED_TH;
  if (itemVoice === "vietnamese_clipped") return `${item}${VIET_SCHWA}`;
  return itemVoice === "voiceless" && itemVoiceFor(item, false, voice) !== "voiceless" ? `${item}${VOICELESS_MARKER}` : item;
};

// At most this many items in one send (as Django's _SEND_MAX_ITEMS), separated by commas.
export const SEND_MAX_ITEMS = 3;

// What's wrong with how the items to send are written, or null. Django checks the same on Send:
// commas between the items ("z z is" is refused), at most SEND_MAX_ITEMS of them, and no letter alone.
export function sendLettersProblem(text: string): string | null {
  const parts = text.split(",").map((p) => p.trim()).filter(Boolean);
  const crowded = parts.find((p) => p.split(/\s+/).length > 1);
  if (crowded) return `“${crowded}”: put a comma between the letters and words, e.g. z, z, is`;
  if (parts.length > SEND_MAX_ITEMS) return `At most ${SEND_MAX_ITEMS} letters and words.`;
  // One item alone must be a word: a letter or digraph is sent at least twice ("s, s").
  const only = parts.length === 1 ? parts[0].toLowerCase().replace(/-$/, "") : null;
  // "tờ" (Vietnamese Phonics) is the letter t ("đờ": đ).
  const bare = only?.endsWith(VIET_SCHWA) ? only.slice(0, -VIET_SCHWA.length) : only;
  if (only && bare && (isLetterOrDigraph(bare) || (bare !== only && [...bare].length === 1))) return `“${only}”: a letter can’t be sent alone. Send it twice (${only}, ${only}) or send a word.`;
  return null;
}

// Each choice says what it plays and where the audio comes from (PhonicsAnalyser's assets/phonics/).
export const PHONICS_VOICES: { value: PhonicsDropdownVoice; label: string; help: string }[] = [
  {
    value: "voiced_english",
    label: "Standard (letters & words)",
    help: 'Letters from phonics/letters/english/ (voiceless as typed, e.g. "s, s, miss"; "z" and "TH" are voiced) and words from phonics/words/ (e.g. "z, z, is").',
  },
  {
    value: "voiced_vietnamese",
    label: "Vietnamese letters only",
    help: 'Type each letter as it is said in Vietnamese: "tờ", "bờ", "chờ", "phờ"… plays its recording in phonics/letters/viet/clipped_to_schwa/ (t.wav, b.wav, ch.wav, ph.wav).',
  },
];

export const phonicsVoiceLabel = (voice: PhonicsVoice) =>
  voice === "voiceless"
    ? "Voiceless letters"
    : voice === "vietnamese_clipped"
      ? "Vietnamese letters, clipped to schwa"
      : (PHONICS_VOICES.find((v) => v.value === voice)?.label ?? voice);

// The content of a "phonics_prompt" message.
export interface PhonicsPrompt {
  phonics_id: string;
  letters: string[]; // lower case NFC, without the "-" marker, e.g. ["s", "s", "miss"] or ["sờ-v"]
  voices?: PhonicsVoice[]; // each item's voicing (older messages: none, all are `voice`)
  voice: PhonicsVoice; // the dropdown's choice
  show_letters?: boolean; // the teacher's "include letters/words": shown under the Play button
  video_id?: string | null; // the teacher's "Include video": a YouTube video ID, shown to the students
  // The teacher's "Target sound": an IPA consonant of the words ("z"), or two ("s,z" for "bus, buzz,
  // bus"). The takes are then scored as a Phonics quiz question: only the words with one count, and
  // only it decides (null/missing: none). See targetSoundList.
  target_sound?: string | null;
  // The teacher's "normalize volume": the students' takes are raised to full volume before they're
  // scored (missing: off, as before).
  normalize?: boolean;
}

// "s,z" -> ["s", "z"]; "z" -> ["z"]; null -> [].
export const targetSoundList = (targetSound: string | null | undefined): string[] =>
  (targetSound ?? "").split(",").map((s) => s.trim()).filter(Boolean);

// As the student and teacher read them: "/s/ and /z/".
export const targetSoundsText = (targetSound: string | null | undefined): string =>
  targetSoundList(targetSound).map((s) => `/${s}/`).join(" and ");

// Each item's voicing.
export const itemVoices = (prompt: PhonicsPrompt): PhonicsVoice[] =>
  prompt.letters.map((_, i) => prompt.voices?.[i] ?? prompt.voice);

// What the student is told the voicing is: the one choice, or "Mixed" when "-" made some items
// voiceless and others not.
export const promptVoiceLabel = (prompt: PhonicsPrompt) => {
  const voices = new Set(itemVoices(prompt));
  return voices.size === 1 ? phonicsVoiceLabel([...voices][0]) : "Mixed: voiceless and voiced";
};

// Every non-empty prompt is scorable: all-voiceless uses the voiceless drills, all-voiced uses
// single/repeat, and voiceless/voiced mixes (e.g. "s-, s-, miss") use the hybrid repeat drill.
export const canScore = (prompt: PhonicsPrompt) => prompt.letters.length > 0;

// The pronounce mode that plays a sound with this voicing. English is "auto", so a chant like
// "z, z, is" works: letters and digraphs play their letter sound (assets/phonics/z.wav), words their
// word clip (assets/phonics/words/is.wav, else synthesized). "viet_clipped" plays the recorded
// Vietnamese letters in PhonicsAnalyser's letters/viet/clipped_to_schwa/ ("viet", letters/viet/normal/,
// isn't used for now).
export const pronounceModeFor = (voice: PhonicsVoice): PhonicsPronounceMode =>
  voice === "voiceless" ? "voiceless"
  : voice === "voiced_english" ? "auto"
  : voice === "vietnamese_clipped" ? "viet_clipped"
  : "viet";

// Teacher only. `letters`: separated by commas or spaces ("z, z, is"); "s-" = voiceless s.
// Django refuses an item that can't be played with its voicing (a word as voiceless, say).
// `videoUrl`: a YouTube link (Django checks it and sends the students its video ID).
export async function sendPhonicsToStudents(
  letters: string,
  voice: PhonicsDropdownVoice,
  showLetters = false,
  videoUrl = "",
  targetSound = "",
  normalize = false,
): Promise<PhonicsPrompt> {
  const res = await api.post<PhonicsPrompt>("/api/phonics/send/", {
    letters,
    voice,
    show_letters: showLetters,
    video_url: videoUrl.trim(),
    target_sound: targetSound,
    normalize,
  });
  return res.data;
}

// The consonants of the words in `letters` ("z, z, ease" -> /z/), for the Target sound dropdown:
// Django's /api/phonics/question_sounds/ (as the teacher app's Phonics question form). Empty when
// there's no word (letters alone can't have a target sound).
export interface TargetSoundChoice {
  ipa: string;
  hint: string | null;
  items: string[];
}

export async function fetchTargetSounds(letters: string): Promise<TargetSoundChoice[]> {
  try {
    const res = await api.get<{ sounds: (TargetSoundChoice & { vowel?: boolean })[] }>(
      "/api/phonics/question_sounds/", { params: { content: letters } });
    return res.data.sounds.filter((s) => !s.vowel);
  } catch {
    return [];
  }
}

// Scores the student's recording of the sent sounds with PhonicsAnalyser (Django's
// /api/phonics/attempt/). One sound: a single drill. Several:
// - all-voiceless -> voiceless_repeat
// - all-words (e.g. "ease, ease, easy", "please, please, pleasing") -> word_drill (checks
//   dropped/devoiced final & linking consonants, vowel quality, and word stress)
// - letters or letter+word chants (e.g. "z, z, is", "s-, s-, miss") -> repeat (re-attaching
//   trailing "-" on voiceless items for hybrid scoring).
export function phonicsDrillFor(prompt: PhonicsPrompt): PhonicsDrillType {
  if (prompt.target_sound) return "question";
  const voices = itemVoices(prompt);
  // Vietnamese Phonics ("tờ, bờ"): against the clipped-to-schwa recordings, as Try it myself.
  if (voices.every((v) => v === "vietnamese_clipped")) return "viet_clipped";
  const allVoiceless = voices.every((v) => v === "voiceless");
  const hasVoiceless = voices.some((v) => v === "voiceless");
  const several = prompt.letters.length > 1;
  const allWords = several && !hasVoiceless && prompt.letters.every((l) => !isLetterOrDigraph(l));
  return allVoiceless
    ? (several ? "voiceless_repeat" : "voiceless")
    : allWords
      ? "word_drill"
      : several
        ? "repeat"
        : "single";
}

export function scorePhonicsTake(prompt: PhonicsPrompt, wav: Blob): Promise<PhonicsAttemptResult> {
  const voices = itemVoices(prompt);
  // With a target sound: scored as a Phonics quiz question ("s-" marks a voiceless item).
  if (prompt.target_sound) {
    return submitPhonicsAttempt({
      audio: wav,
      target: prompt.letters.map((l, i) => (voices[i] === "voiceless" ? `${l}${VOICELESS_MARKER}` : l)).join(", "),
      drillType: "question",
      targetSound: prompt.target_sound,
    });
  }
  if (voices.every((v) => v === "vietnamese_clipped")) {
    return submitPhonicsAttempt({ audio: wav, target: prompt.letters.join(", "), drillType: "viet_clipped" });
  }
  const allVoiceless = voices.every((v) => v === "voiceless");
  const hasVoiceless = voices.some((v) => v === "voiceless");
  const several = prompt.letters.length > 1;
  const target =
    !allVoiceless && hasVoiceless
      ? prompt.letters.map((l, i) => (voices[i] === "voiceless" ? `${l}${VOICELESS_MARKER}` : l)).join(", ")
      : prompt.letters.join(", ");
  return submitPhonicsAttempt({
    audio: wav,
    target,
    drillType: phonicsDrillFor(prompt),
    mode: !allVoiceless && !several ? "auto" : undefined,
  }).then(wordOnlyScore);
}

// For letter-lead-in chants (e.g. "z, z, is", "s-, s-, miss", "ch, ch, teach"): the word
// occurrence(s). Null for all-letter, all-word (word_drill such as "ease, ease, easy") or
// single-sound takes.
export function chantWordOccurrences(result: PhonicsAttemptResult): Array<PhonicsOccurrenceScore | WordOccurrenceScore> | null {
  if (!("occurrences" in result) || result.occurrences.length < 2) return null;
  const occs = result.occurrences;
  if (!occs.every((o): o is PhonicsOccurrenceScore | WordOccurrenceScore => "mode" in o)) return null;
  const words = occs.filter((o) => o.mode === "word");
  const letters = occs.filter((o) => o.mode !== "word");
  return letters.length > 0 && words.length > 0 ? words : null;
}

// PhonicsAnalyser's grades (scorer.score_to_grade).
export const gradeForScore = (n: number) =>
  n >= 85 ? "Excellent" : n >= 70 ? "Good" : n >= 50 ? "Needs Practice" : "Try Again";

// In a letter-lead-in chant the letters only lead in: the overall score and grade are the word's
// (the mean of the words' scores, a missing word counting 0). The letters' own scores stay in
// `occurrences`. The student sees this score, and it is what Submit hands in to the teacher.
function wordOnlyScore(result: PhonicsAttemptResult): PhonicsAttemptResult {
  const words = chantWordOccurrences(result);
  if (!words) return result;
  const mean = words.reduce((sum, w) => sum + (w.missing ? 0 : w.score), 0) / words.length;
  const overall = Math.round(mean * 10) / 10;
  return { ...result, overall_score: overall, grade: gradeForScore(overall) };
}

// A student's handed-in take, as Django keeps it (latest per student) and sends it to the teacher
// ("phonics_result"). `score` is null when an older take wasn't scored.
export interface PhonicsTake {
  user_name: string;
  phonics_id: string;
  attempt: number;
  submitted_at: string;
  recording_s3_key: string;
  score: {
    overall_score: number;
    grade: string;
    feedback: string[];
    // counts/passed: a take with a target sound (counts false: practice). target_sound: its sound.
    // target_heard: what was heard for it (the target, its voiceless partner, or "": dropped).
    // model_heard: a hint, the speech model's guess when it was a different sound altogether.
    sounds: {
      target: string; score: number | null; grade: string; missing: boolean;
      counts?: boolean; passed?: boolean; target_heard?: string; model_heard?: string;
      target_sound?: string; // the word's own target sound, when the take had two
    }[];
    target_sound?: string;
  } | null;
}

// The sent exercise, as Django keeps it.
export interface PhonicsExercise extends PhonicsPrompt {
  sent_at: string;
}

// A student hands in their take: the recording (saved to S3) and their Get Score reply, if any.
export async function submitPhonicsTake(prompt: PhonicsPrompt, wav: Blob, result: PhonicsAttemptResult | null): Promise<PhonicsTake> {
  const form = new FormData();
  form.append("phonics_id", prompt.phonics_id);
  form.append("recorded_file", wav, "recording.wav");
  if (result) form.append("result", JSON.stringify(result));
  const res = await api.post<PhonicsTake>("/api/phonics/submit/", form);
  return res.data;
}

// Teacher only: the latest exercise sent with `voice` (or `phonicsId`) and each student's latest take.
export async function loadPhonicsResults(
  phonicsId: string | undefined,
  voice: PhonicsDropdownVoice,
): Promise<{ exercise: PhonicsExercise | null; results: PhonicsTake[] }> {
  const res = await api.get("/api/phonics/results/", { params: phonicsId ? { phonics_id: phonicsId } : { voice } });
  return res.data;
}

// Teacher only: a student's latest handed-in recording, as a URL the player can use.
export async function loadPhonicsRecording(take: PhonicsTake): Promise<string> {
  const res = await api.get("/api/phonics/recording/", {
    params: { phonics_id: take.phonics_id, user_name: take.user_name },
    responseType: "blob",
  });
  return URL.createObjectURL(res.data as Blob);
}
