import IpaPanel from "../ipa/IpaPanel";
import ComparePhonicsIpa from "./ComparePhonicsIpa";
import { sendButtonClass } from "../shared/sendButton";
import { useEffect, useRef, useState } from "react";
import { useRecorder } from "../shadowing/useRecorder";
import PhonicsResults from "./PhonicsResults";
import PhonicsScoringNote from "./PhonicsScoringNote";
import PhonicsTargetChecksNote from "./PhonicsTargetChecksNote";
import { findDefaultPhonicsVideo, loadPhonicsItems, parsePhonicsString, playPhonicsItems } from "./phonicsPlayer";
import {
  fetchPhonicsHealth,
  fetchPhonicsVideos,
  submitPhonicsAttempt,
  type PhonicsAttemptResult,
  type PhonicsDrillType,
  type PhonicsHealthResponse,
  type PhonicsRepeatResult,
  type PhonicsSingleResult,
  type PhonicsVideosMap,
  type QuestionDrillResult,
  type VietClippedResult,
  type VoicelessRepeatResult,
  type WordDrillResult,
} from "./phonicsClient";
import {
  PHONICS_VOICES,
  SEND_MAX_ITEMS,
  fetchTargetSounds,
  itemVoices,
  phonicsDrillFor,
  phonicsVoiceLabel,
  scorePhonicsTake,
  sendLettersProblem,
  sendPhonicsToStudents,
  writtenItem,
  type PhonicsDropdownVoice,
  type PhonicsPrompt,
  type TargetSoundChoice,
  targetSoundList,
  targetSoundsText,
} from "./phonicsPrompt";

// The teacher's Phonics tab: send letters/words to the students (Django's /api/phonics/*, which
// forwards to VoiceAnalyzer's phonics pipeline), try the same string yourself and see the score,
// and see the students' handed-in takes.

const isRepeat = (d: PhonicsDrillType) => d === "repeat" || d === "word_drill" || d === "voiceless_repeat";

const LEAD_LETTER_TO_IPA: Record<string, string[]> = {
  b: ["b"], c: ["k", "s"], ck: ["k"], ch: ["tʃ"], d: ["d"], f: ["f"], ph: ["f"],
  g: ["ɡ", "dʒ"], h: ["h"], j: ["dʒ"], k: ["k"], l: ["l"], m: ["m"], n: ["n"],
  ng: ["ŋ"], p: ["p"], r: ["ɹ"], s: ["s"], sh: ["ʃ"], t: ["t"], th: ["θ", "ð"],
  v: ["v"], w: ["w"], wh: ["w"], y: ["j"], z: ["z"],
};

// Auto-pick the obvious Target sound when there's only one consonant in the words ("ease, ease, easy"
// -> /z/) or a single unique lead-in letter matches one consonant ("z, z, lives" -> /z/, "s-, s-, miss" -> /s/).
function pickDefaultTargetSound(lettersText: string, choices: TargetSoundChoice[]): string {
  if (choices.length === 0) return "";
  if (choices.length === 1) return choices[0].ipa;
  const parts = lettersText
    .split(",")
    .map((p) => p.trim().toLowerCase().replace(/-$/, ""))
    .filter(Boolean);
  const leadLetters = [...new Set(parts.filter((p) => p in LEAD_LETTER_TO_IPA))];
  if (leadLetters.length === 1) {
    const candidates = LEAD_LETTER_TO_IPA[leadLetters[0]];
    const matched = choices.filter((c) => candidates.includes(c.ipa));
    if (matched.length === 1) return matched[0].ipa;
  }
  return "";
}

const errorText = (err: unknown, what: string) => {
  const data = (err as { response?: { data?: unknown } }).response?.data;
  const detail =
    data && typeof data === "object" && "error" in data ? String((data as { error: unknown }).error)
    : data && typeof data === "object" && "detail" in data ? String((data as { detail: unknown }).detail)
    : err instanceof Error ? err.message : String(err);
  return `${what} failed: ${detail}`;
};

type PhonicsSubtab = PhonicsDropdownVoice | "ipa" | "compare";

const SUBTABS: { value: PhonicsSubtab; label: string }[] = [
  { value: "voiced_english", label: "English Phonics" },
  { value: "ipa", label: "IPA Training" },
  { value: "voiced_vietnamese", label: "Vietnamese Phonics" },
  { value: "compare", label: "Compare Phonics/IPA" },
];

// The teacher's Phonics tab: subtabs for the English and Vietnamese benches (each with its own
// voicing), IPA Training and Compare Phonics/IPA. All stay mounted (only hidden) so a string, a take
// and its score survive switching between them. The IPA and Compare panels have their own top
// margin (they used to be tabs of their own), removed here by *:mt-0.
export default function PhonicsPanel() {
  const [subtab, setSubtab] = useState<PhonicsSubtab>("voiced_english");
  return (
    <div className="flex flex-col mt-[30px] bg-white rounded-b-md">
      <div className="flex gap-1 px-3 pt-3 border-b border-gray-300">
        {SUBTABS.map((t) => (
          <button
            key={t.value}
            onClick={() => setSubtab(t.value)}
            className={`px-4 py-1.5 rounded-t-md text-sm font-medium ${
              subtab === t.value ? "bg-teal-600 text-white" : "bg-gray-200 text-gray-700 hover:bg-gray-300"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {SUBTABS.map((t) => (
        <div key={t.value} hidden={subtab !== t.value} className="*:mt-0">
          {t.value === "ipa" ? <IpaPanel />
            : t.value === "compare" ? <ComparePhonicsIpa />
            : <PhonicsBench voice={t.value} />}
        </div>
      ))}
    </div>
  );
}

// One subtab. English: letters, words and "-" voiceless letters, sent with a Target phoneme and
// scored. Vietnamese: "tờ, bờ, chờ" (phonics/letters/viet/clipped_to_schwa/), for ▶ Play
// only (sending and scoring need a Target phoneme, which only English words have).
function PhonicsBench({ voice }: { voice: PhonicsDropdownVoice }) {
  const sendVoice = voice;
  const isEnglish = voice === "voiced_english";

  const [health, setHealth] = useState<PhonicsHealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [scoring, setScoring] = useState(false);
  // Send To Students: letters, digraphs or words (e.g. "z, z, is") and how they should be sounded;
  // an item ending in "-" is voiceless whatever the dropdown says ("s-, s-, miss"). The outcome is
  // shown next to the button.
  const [sendLetters, setSendLetters] = useState("");
  // "include letters/words": the students see them under the Play button (off: listening only).
  const [sendShowLetters, setSendShowLetters] = useState(false);
  // "normalize volume": the students' takes are raised to full volume before they're scored.
  const [sendNormalize, setSendNormalize] = useState(false);
  // "Include video": a coaching video (an unlisted YouTube link, say) the students watch with the
  // sounds. Auto-fills from PhonicsAnalyser's assets/phonics/videos.json when the string has one
  // unique letter/digraph sound; can still be edited/overridden manually. Ticked, a link is required.
  const [videos, setVideos] = useState<PhonicsVideosMap | null>(null);
  const [sendIncludeVideo, setSendIncludeVideo] = useState(false);
  const [sendVideoUrl, setSendVideoUrl] = useState("");
  const videoManuallyEdited = useRef(false);
  const [sending, setSending] = useState(false);
  const [sendMessage, setSendMessage] = useState<{ ok: boolean; text: string } | null>(null);
  // Commas between the items and at most SEND_MAX_ITEMS of them, shown as the teacher types.
  const sendProblem = sendLettersProblem(sendLetters);
  // "Target sound" (required): a consonant of the words (Standard mode only). Every live Phonics
  // take is scored as a Phonics quiz question: only words containing the target sound count, and
  // lead-in letters are practice only. Auto-selects the obvious sound when unambiguous.
  const [targetSound, setTargetSound] = useState("");
  // An optional second target phoneme ("bus, buzz, bus": /s/ and /z/). Live sends only.
  const [secondTarget, setSecondTarget] = useState("");
  const [soundChoices, setSoundChoices] = useState<{ letters: string; sounds: TargetSoundChoice[] } | null>(null);
  const targetSoundsWanted = sendVoice === "voiced_english" && !!sendLetters.trim() && !sendProblem;
  useEffect(() => {
    if (!targetSoundsWanted) return;
    let live = true;
    const letters = sendLetters;
    const timer = window.setTimeout(() => {
      fetchTargetSounds(letters).then((sounds) => {
        if (!live) return;
        setSoundChoices({ letters, sounds });
        setTargetSound((prev) =>
          sounds.some((c) => c.ipa === prev) ? prev : pickDefaultTargetSound(letters, sounds),
        );
      });
    }, 500);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [sendLetters, targetSoundsWanted]);
  const targetChoices = targetSoundsWanted && soundChoices?.letters === sendLetters ? soundChoices.sounds : [];
  // Why the dropdown can't be used right now (it's always shown, greyed out with this reason).
  const targetSoundBlocked =
    !sendLetters.trim() ? "Type at least one word (e.g. z, z, ease or ease, ease, easy)."
    : sendProblem ? "Fix the letters and words first."
    : soundChoices?.letters !== sendLetters ? "Reading the sounds…"
    : targetChoices.length === 0 ? "Add a word with a consonant sound (e.g. ease): letters alone can't be sent or scored."
    : null;
  const firstTarget = targetChoices.some((c) => c.ipa === targetSound) ? targetSound : "";
  const chosenSecond =
    firstTarget && secondTarget !== firstTarget && targetChoices.some((c) => c.ipa === secondTarget) ? secondTarget : "";
  // What's sent and scored: "z", or "s,z" with a second one.
  const chosenTarget = [firstTarget, chosenSecond].filter(Boolean).join(",");
  // "Play": the teacher hears the input as the students' Play button would play it. Clips are
  // kept (by "voice:letter") for the next plays.
  const stringClips = useRef(new Map<string, string>());
  const [stringState, setStringState] = useState<"idle" | "loading" | "playing">("idle");
  // The exercise last sent from this page (reloads the student results at the bottom).
  const [sentId, setSentId] = useState<string | undefined>(undefined);
  // Try it myself: the score of the teacher's own take of the Send To Students string, and the
  // drill it was scored with (the one the students' takes get).
  const [result, setResult] = useState<{ score: PhonicsAttemptResult; drill: PhonicsDrillType } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Try it myself's "Normalize volume": raise the take to full volume before scoring (off by default,
  // as the students record; PhonicsAnalyser also rescales every take itself). Applies to the next
  // recording.
  const [normalizeAudio, setNormalizeAudio] = useState(false);
  const { recording, converting, take, error: recorderError, record, stop } = useRecorder({ normalize: normalizeAudio });

  const checkHealth = () => {
    setHealthError(null);
    fetchPhonicsHealth()
      .then(setHealth)
      .catch((err) => {
        setHealth(null);
        setHealthError(errorText(err, "Checking the phonics server"));
      });
    fetchPhonicsVideos()
      .then(setVideos)
      .catch(() => {});
  };
  useEffect(checkHealth, []);

  // Auto-fill the coaching video URL whenever the phonics string resolves to a single unique
  // letter/digraph sound that has a default URL in PhonicsAnalyser's assets/phonics/videos.json.
  const defaultVideo = findDefaultPhonicsVideo(sendLetters, sendVoice, videos);
  const defaultVideoKey = defaultVideo ? `${defaultVideo.bucket}:${defaultVideo.letter}:${defaultVideo.url}` : "";
  useEffect(() => {
    if (defaultVideo) {
      videoManuallyEdited.current = false;
      setSendVideoUrl(defaultVideo.url);
    } else if (!videoManuallyEdited.current) {
      setSendVideoUrl("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultVideoKey]);

  useEffect(() => {
    const kept = stringClips.current;
    return () => {
      kept.forEach((url) => URL.revokeObjectURL(url));
      kept.clear();
    };
  }, []);

  const playString = async () => {
    if (stringState !== "idle" || sendProblem) return;
    setSendMessage(null);
    try {
      const items = parsePhonicsString(sendLetters, sendVoice);
      if (items.length === 0) return;
      if (items.some((it) => !stringClips.current.has(it.key))) {
        setStringState("loading");
        await loadPhonicsItems(items, stringClips.current);
      }
      setStringState("playing");
      await playPhonicsItems(items, stringClips.current);
    } catch (err) {
      setSendMessage({ ok: false, text: errorText(err, "Playing the string") });
    } finally {
      setStringState("idle");
    }
  };

  const sendToStudents = async () => {
    if (!sendLetters.trim() || sendProblem || sending) return;
    // Vietnamese letters have no target phoneme: they're scored against the clipped-to-schwa recordings.
    if (isEnglish && !chosenTarget) {
      setSendMessage({ ok: false, text: "Choose a Target phoneme first (at least one word is required)." });
      return;
    }
    if (sendIncludeVideo && !sendVideoUrl.trim()) {
      setSendMessage({ ok: false, text: "Enter the video link, or untick “Include video”." });
      return;
    }
    setSending(true);
    setSendMessage(null);
    try {
      const sent = isEnglish
        ? await sendPhonicsToStudents(sendLetters, sendVoice, sendShowLetters, sendIncludeVideo ? sendVideoUrl : "", chosenTarget, sendNormalize)
        : await sendPhonicsToStudents(sendLetters, sendVoice, sendShowLetters, "", "", sendNormalize);
      setSentId(sent.phonics_id);
      // As the teacher would write it: the dropdown's choice, and "-" on the items it made voiceless.
      const voices = itemVoices(sent);
      const items = sent.letters.map((l, i) => writtenItem(l, voices[i], sent.voice));
      setSendMessage({
        ok: true,
        text: `Sent ${items.join(", ")} (${phonicsVoiceLabel(sent.voice)})${sent.target_sound ? `, target ${targetSoundList(sent.target_sound).length > 1 ? "phonemes" : "phoneme"} ${targetSoundsText(sent.target_sound)},` : ""}${sent.video_id ? " with the video" : ""} to the students.`,
      });
    } catch (err) {
      setSendMessage({ ok: false, text: errorText(err, "Sending") });
    } finally {
      setSending(false);
    }
  };

  // Try it myself: the take is scored against the Send To Students string, as a student's take of
  // it would be (scorePhonicsTake).
  // Vietnamese: "tờ, bờ" is scored as the clipped-to-schwa letters "t, b" (scoreVietClipped).
  const score = async () => {
    if (!take || scoring) return;
    if (!isEnglish) return scoreVietClipped();
    let prompt: PhonicsPrompt;
    try {
      const items = parsePhonicsString(sendLetters, sendVoice);
      if (items.length === 0) {
        setError("Type the letters or words in the Send To Students box first.");
        return;
      }
      if (!chosenTarget) {
        setError("Choose a Target phoneme first (at least one word is required).");
        return;
      }
      prompt = {
        phonics_id: "", letters: items.map((it) => it.letter), voices: items.map((it) => it.voice), voice: sendVoice,
        target_sound: chosenTarget,
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return;
    }
    setScoring(true);
    setError(null);
    setResult(null);
    try {
      setResult({ score: await scorePhonicsTake(prompt, take.wav), drill: phonicsDrillFor(prompt) });
    } catch (err) {
      setError(errorText(err, "Scoring"));
    } finally {
      setScoring(false);
    }
  };

  const input = "border border-gray-300 rounded px-2 py-1 bg-white";
  const button = "px-3 py-1.5 rounded text-white font-medium disabled:opacity-50";
  // Something to send: the letters/words, written correctly, and (English) a target phoneme.
  const sendReady = !!sendLetters.trim() && !sendProblem && (!isEnglish || !!chosenTarget);
  const scoreVietClipped = async () => {
    if (!take) return;
    let target: string;
    try {
      const items = parsePhonicsString(sendLetters, sendVoice);
      if (items.length === 0) {
        setError("Type the Vietnamese letters first, e.g. tờ, bờ.");
        return;
      }
      target = items.map((it) => it.letter).join(", ");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return;
    }
    setScoring(true);
    setError(null);
    setResult(null);
    try {
      setResult({ score: await submitPhonicsAttempt({ audio: take.wav, target, drillType: "viet_clipped" }), drill: "viet_clipped" });
    } catch (err) {
      setError(errorText(err, "Scoring"));
    } finally {
      setScoring(false);
    }
  };

  const shownError = error ?? recorderError;

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-gray-800">{isEnglish ? "English Phonics" : "Vietnamese Phonics"}</h2>
        {/* The phonics server's readiness (Django → VoiceAnalyzer). */}
        <div className="flex items-center gap-2 text-xs">
          {health ? (
            <span className={health.status === "ok" ? "text-green-700" : "text-amber-700"}>
              Server: {health.status} · model {health.model_loaded ? "loaded" : "loads on first use"}
              {!health.espeak_available && " · eSpeak missing"}
              {!health.ffmpeg_available && " · ffmpeg missing"}
            </span>
          ) : healthError ? (
            <span className="text-red-700">{healthError}</span>
          ) : (
            <span className="text-gray-500">Checking the server…</span>
          )}
          <button onClick={checkHealth} className="underline text-gray-600 hover:text-gray-900">Recheck</button>
        </div>
      </div>

      <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={sendToStudents}
          disabled={!sendReady || sending}
          title={isEnglish && !chosenTarget ? "Choose a Target phoneme first (requires at least one word)" : undefined}
          className={sendButtonClass(sendReady)}
        >
          {sending ? "Sending…" : "Send To Students"}
        </button>
        <input
          value={sendLetters}
          onChange={(e) => { setSendLetters(e.target.value); setResult(null); }}
          placeholder={isEnglish ? "e.g. z, z, is  or  s, s, miss" : "e.g. tờ, bờ, chờ"}
          aria-label={`Letters, digraphs or words to send, separated by commas, at most ${SEND_MAX_ITEMS}`}
          title={`Separate them with commas, at most ${SEND_MAX_ITEMS}`}
          className={`${input} w-56`}
        />
        <button
          onClick={() => void playString()}
          disabled={!sendLetters.trim() || !!sendProblem || stringState !== "idle"}
          className={`${button} bg-teal-600 hover:bg-teal-700`}
        >
          {stringState === "loading" ? "Loading…" : stringState === "playing" ? "Playing…" : "▶ Play"}
        </button>
        {sendProblem ? (
          <span className="text-sm text-red-700" role="alert">{sendProblem}</span>
        ) : sendMessage && (
          <span className={`text-sm ${sendMessage.ok ? "text-green-700" : "text-red-700"}`}>{sendMessage.text}</span>
        )}
      </div>
      {isEnglish ? (<>
      {/* The two letters that can be voiced or voiceless: s and th. */}
      <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-gray-800">
        <b>Two special cases: s and th.</b> Like every voiceless letter (<b>p, t, c, k, ck, ch, f, ph, sh, h</b>),
        they play <b>voiceless</b> (air only) as typed:
        <ul className="m-0 mt-1 pl-5 list-disc">
          <li>
            <code className="font-semibold text-red-700">s</code> = voiceless s, e.g.{" "}
            <code className="font-semibold text-red-700">"s, s, miss"</code>. For a <b>voiced</b> s, type{" "}
            <code className="font-semibold text-red-700">z</code>, e.g. <code className="font-semibold text-red-700">"z, z, is"</code>.
          </li>
          <li>
            <code className="font-semibold text-red-700">th</code> = voiceless th as in “thin”, e.g.{" "}
            <code className="font-semibold text-red-700">"th, th, thin"</code>. For a <b>voiced</b> th as in “this”, type{" "}
            <code className="font-semibold text-red-700">TH</code> in capitals, e.g.{" "}
            <code className="font-semibold text-red-700">"TH, TH, this"</code>.
          </li>
        </ul>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <label className="flex items-center gap-2 text-sm text-gray-800">
          <input type="checkbox" checked={sendShowLetters} onChange={(e) => setSendShowLetters(e.target.checked)} />
          include letters/words
        </label>
        <label
          className="flex items-center gap-2 text-sm text-gray-800"
          title="The students' recordings are raised to full volume before they are scored"
        >
          <input type="checkbox" checked={sendNormalize} onChange={(e) => setSendNormalize(e.target.checked)} />
          normalize volume
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-800">
          <input
            type="checkbox"
            checked={sendIncludeVideo}
            onChange={(e) => {
              const checked = e.target.checked;
              setSendIncludeVideo(checked);
              if (checked) {
                if (!sendVideoUrl.trim() && defaultVideo) {
                  videoManuallyEdited.current = false;
                  setSendVideoUrl(defaultVideo.url);
                }
                // Refresh videos.json live so edits made while the tab is open apply immediately.
                fetchPhonicsVideos()
                  .then((fresh) => {
                    setVideos(fresh);
                    const matched = findDefaultPhonicsVideo(sendLetters, sendVoice, fresh);
                    if (matched && !videoManuallyEdited.current) {
                      setSendVideoUrl(matched.url);
                    }
                  })
                  .catch(() => {});
              }
            }}
          />
          Include video
        </label>
        {sendIncludeVideo && (
          <>
            <input
              type="url"
              value={sendVideoUrl}
              onChange={(e) => {
                videoManuallyEdited.current = true;
                setSendVideoUrl(e.target.value);
              }}
              placeholder="https://youtu.be/…"
              aria-label="Video URL"
              className={`${input} w-80 text-sm`}
            />
            {defaultVideo && sendVideoUrl.trim() === defaultVideo.url && (
              <span className="text-xs text-teal-700">
                Default for {defaultVideo.bucket} &ldquo;{defaultVideo.letter}&rdquo;
              </span>
            )}
          </>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <label className="flex flex-wrap items-center gap-2 text-sm text-gray-800">
          <b className="text-red-700">Target phoneme *</b>
          <select
            value={firstTarget}
            onChange={(e) => { setTargetSound(e.target.value); setResult(null); }}
            disabled={!!targetSoundBlocked}
            className={`${input} disabled:opacity-50`}
          >
            <option value="">Choose a target phoneme…</option>
            {targetChoices.map((c) => (
              <option key={c.ipa} value={c.ipa}>
                /{c.ipa}/{c.hint ? ` ${c.hint}` : ""} (in {c.items.join(", ")})
              </option>
            ))}
          </select>
          {targetChoices.length > 1 && (
            <select
              value={chosenSecond}
              onChange={(e) => { setSecondTarget(e.target.value); setResult(null); }}
              disabled={!!targetSoundBlocked || !firstTarget}
              aria-label="Second target phoneme"
              title="Optional: a second sound to check, e.g. /s/ and /z/ in “bus, buzz, bus”"
              className={`${input} disabled:opacity-50`}
            >
              <option value="">+ second phoneme (optional)</option>
              {targetChoices.filter((c) => c.ipa !== firstTarget).map((c) => (
                <option key={c.ipa} value={c.ipa}>
                  /{c.ipa}/{c.hint ? ` ${c.hint}` : ""} (in {c.items.join(", ")})
                </option>
              ))}
            </select>
          )}
          {targetSoundBlocked && <span className="text-gray-500">{targetSoundBlocked}</span>}
        </label>
        <p className="m-0 text-sm text-gray-600 leading-relaxed">
          {chosenTarget ? (
            <>
              Scored as a Phonics quiz question: <b>only words</b> with <b>{targetSoundsText(chosenTarget).replace(" and ", " or ")}</b>{" "}
              get scored (pass or fail).{" "}
              {chosenSecond
                ? <>Each word is checked for its own target phoneme (e.g. /s/ in “bus”, /z/ in “buzz”); a word with both must get both right. </>
                : <>A word fails when {targetSoundsText(chosenTarget)} is dropped or said without voice (“eass” for “ease”).{" "}</>}
              <b>Individual letters that appear with words (e.g. <span className="text-red-700">"z, z, his"</span>)
              won't get scored</b> — they are practice only, along with any words without {targetSoundsText(chosenTarget).replace(" and ", " or ")}.
            </>
          ) : (
            <>
              Required to send or score: pick the consonant phoneme to check. Every live Phonics drill is scored on its
              target phoneme (pass or fail), just like a Phonics quiz question.{" "}
              <b>Individual letters that appear with words (e.g. <span className="text-red-700">"z, z, his"</span>)
              won't get scored — only the words do.</b>
            </>
          )}
        </p>
        <PhonicsTargetChecksNote />
      </div>
      <p className="m-0 text-sm text-gray-600 leading-relaxed">
        Letters play from PhonicsAnalyser's phonics/letters/english/ (voiced/ or voiceless/), words from
        phonics/words/, e.g. <span className="font-semibold text-red-700">"z, z, is"</span>.
      </p>
      {/* The "-" marker: per-item voicing in one send. */}
      {/* How many items, and the commas between them. */}
      <p className="m-0 text-sm text-gray-600 leading-relaxed">
        Note: send 1 to {SEND_MAX_ITEMS} items separated by commas, including <b>at least one word</b> and a{" "}
        <b>Target phoneme</b>, e.g. <span className="font-semibold text-red-700">"ease"</span>,{" "}
        <span className="font-semibold text-red-700">"ease, easy"</span> or{" "}
        <span className="font-semibold text-red-700">"z, z, ease"</span>. Strings without commas (
        <span className="font-semibold text-red-700">"z z ease"</span>), letters-only strings (
        <span className="font-semibold text-red-700">"z, z, z"</span>), or strings with more than {SEND_MAX_ITEMS}{" "}
        items can't be sent.
      </p>
      <PhonicsScoringNote />
      </>) : (<>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <label className="flex items-center gap-2 text-sm text-gray-800" title="Show the letters (e.g. tờ, bờ) to the students under the Play button">
            <input type="checkbox" checked={sendShowLetters} onChange={(e) => setSendShowLetters(e.target.checked)} />
            include letters/words
          </label>
          <label
            className="flex items-center gap-2 text-sm text-gray-800"
            title="The students' recordings are raised to full volume before they are scored"
          >
            <input type="checkbox" checked={sendNormalize} onChange={(e) => setSendNormalize(e.target.checked)} />
            normalize volume
          </label>
        </div>
        <p className="m-0 text-sm text-gray-600 leading-relaxed">
          {PHONICS_VOICES.find((v) => v.value === "voiced_vietnamese")?.help} Type them separated by commas, then
          press ▶ Play to hear them. Send To Students sends 2 to {SEND_MAX_ITEMS} letters (e.g. tờ, bờ):
          the students listen, record, and are scored as in Try it myself below (short and light scores best).
        </p>
      </>)}
      </div>
      {/* Try it myself: record and score your own take. */}
      <fieldset className="flex flex-col gap-2 rounded-md border border-gray-400 p-3">
      <legend className="px-1 text-lg font-semibold text-gray-800">Try it myself</legend>
      <p className="m-0 text-sm text-gray-600">
        {isEnglish
          ? "Record the Send To Students string and score it as the students' takes are scored."
          : "Record the letters above (e.g. tờ, bờ) and score them against the clipped-to-schwa recordings: short and light scores best, a full Vietnamese \"tờ\" or a swallowed \"ờ\" loses points."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => { setResult(null); void record(); }}
          disabled={recording || converting || scoring}
          className={`${button} bg-red-600 hover:bg-red-700`}
        >
          {take ? "Record again" : "● Record"}
        </button>
        <button onClick={stop} disabled={!recording} className="px-3 py-1.5 rounded bg-gray-300 hover:bg-gray-400 text-gray-800 disabled:opacity-50">
          Stop
        </button>
        <label
          className="flex items-center gap-1.5 text-sm text-gray-700"
          title="Raise the recording to full volume before it is scored (applies to the next recording; for the students' takes, use “normalize volume” by Send To Students)"
        >
          <input
            type="checkbox"
            checked={normalizeAudio}
            disabled={recording || converting}
            onChange={(e) => setNormalizeAudio(e.target.checked)}
          />
          Normalize volume
        </label>
        {recording && <span className="text-sm text-red-600 animate-pulse">Recording… say it, then Stop.</span>}
        {converting && <span className="text-sm text-gray-600">Preparing…</span>}
        {take && !recording && (
          <>
            <audio key={take.url} src={take.url} controls className="h-8" />
            <button
              onClick={score}
              disabled={scoring || !sendLetters.trim() || (isEnglish && (!!sendProblem || !chosenTarget))}
              title={isEnglish && !chosenTarget ? "Choose a Target phoneme first" : undefined}
              className={`${button} bg-blue-600 hover:bg-blue-700`}
            >
              {scoring ? "Scoring…" : "Score it"}
            </button>
          </>
        )}
      </div>

      {shownError && <p className="m-0 text-sm text-red-700">⚠️ {shownError}</p>}
      {result && <ResultView result={result.score} drill={result.drill} />}
      </fieldset>

      {/* The students' handed-in takes (Submit in their Phonics view). */}
      <PhonicsResults phonicsId={sentId} voice={voice} />
    </div>
  );
}

function Warnings({ list }: { list: string[] | undefined }) {
  if (!list?.length) return null;
  return (
    <ul className="m-0 mt-1 pl-5 list-disc text-xs text-amber-700">
      {list.map((w, i) => <li key={i}>{w}</li>)}
    </ul>
  );
}

const scoreClass = (n: number) => (n >= 80 ? "text-green-700" : n >= 60 ? "text-amber-700" : "text-red-700");
const cell = "border border-gray-200 px-2 py-1 text-left align-top";

// The score: the overall line and feedback, then the drill's own details.
function ResultView({ result, drill }: { result: PhonicsAttemptResult; drill: PhonicsDrillType }) {
  return (
    <div className="flex flex-col gap-2 rounded border border-blue-200 bg-blue-50 p-3 text-sm">
      <div>
        <span className={`text-xl font-bold ${scoreClass(result.overall_score)}`}>{Math.round(result.overall_score)}</span>
        <span className="text-gray-700"> / 100 · grade {result.grade}</span>
        <span className="text-gray-500"> · {(result.audio_duration_ms / 1000).toFixed(1)} s of audio</span>
      </div>
      {result.feedback.length > 0 && (
        <ul className="m-0 pl-5 list-disc text-gray-800">
          {result.feedback.map((f, i) => <li key={i}>{f}</li>)}
        </ul>
      )}
      <Warnings list={result.warnings} />

      {drill === "single" && <SingleDetails r={result as PhonicsSingleResult} />}
      {isRepeat(drill) && <RepeatDetails r={result as PhonicsRepeatResult | WordDrillResult | VoicelessRepeatResult} />}
      {drill === "question" && <QuestionDetails r={result as QuestionDrillResult} />}
      {drill === "viet_clipped" && <VietClippedDetails r={result as VietClippedResult} />}

      <details>
        <summary className="cursor-pointer text-xs text-gray-500">Raw reply</summary>
        <pre className="m-0 mt-1 max-h-64 overflow-auto bg-white p-2 text-xs">{JSON.stringify(result, null, 2)}</pre>
      </details>
    </div>
  );
}

// Each clipped letter: its score, and the length (scored) and energy (shown only) of its open "ờ"
// against the clipped recording's (the target) and the normal one's (the 0 end of the scale).
function VietClippedDetails({ r }: { r: VietClippedResult }) {
  return (
    <table className="border-collapse text-xs bg-white">
      <thead>
        <tr>
          <th className={cell}>#</th>
          <th className={cell}>Letter</th>
          <th className={cell}>Score</th>
          <th className={cell}>Consonant</th>
          <th className={cell}>“ờ” energy (clipped / normal)</th>
          <th className={cell}>“ờ” ms, scored (clipped / normal)</th>
          <th className={cell}>Feedback</th>
        </tr>
      </thead>
      <tbody>
        {r.occurrences.map((o) => (
          <tr key={o.index}>
            <td className={cell}>{o.index}</td>
            <td className={cell}>{o.target}ờ</td>
            <td className={`${cell} font-semibold ${scoreClass(o.score)}`}>{Math.round(o.score)}</td>
            <td className={cell}>{o.missing ? "—" : o.consonant_ok ? "✓" : `sounds like ${o.sounds_like}ờ`}</td>
            <td className={cell}>{o.energy_ms ?? "—"} ({o.reference_energy_ms} / {o.normal_energy_ms})</td>
            <td className={cell}>{o.vowel_ms ?? "—"} ({o.reference_vowel_ms} / {o.normal_vowel_ms})</td>
            <td className={cell}>{o.feedback.join(" ")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SingleDetails({ r }: { r: PhonicsSingleResult }) {
  const d = r.phonics_diagnostics;
  return (
    <>
      <div className="text-gray-700">
        Expected /{r.target_phonemes.join(" ")}/ · heard /{r.heard_phonemes.join(" ")}/
      </div>
      {r.phoneme_scores.length > 0 && (
        <table className="border-collapse bg-white">
          <thead>
            <tr><th className={cell}>Sound</th><th className={cell}>Score</th><th className={cell}>Heard instead</th><th className={cell}>Note</th></tr>
          </thead>
          <tbody>
            {r.phoneme_scores.map((p, i) => (
              <tr key={i}>
                <td className={cell}><strong>{p.phoneme}</strong> <span className="text-gray-500">{p.hint}</span></td>
                <td className={`${cell} ${scoreClass(p.score)}`}>{Math.round(p.score)} <span className="text-gray-500">({p.status})</span></td>
                <td className={cell}>{p.heard_instead ?? "—"}</td>
                <td className={cell}>{p.feedback ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {d && (
        <div className="text-gray-700">
          Letter sound: purity {Math.round(d.purity_score)}, length {Math.round(d.length_score)}
          {d.heavy_vowel_detected && <span className="text-red-700"> · added vowel (“bờ”)</span>}
          {d.vietnamese_habit_detected && <span className="text-red-700"> · Vietnamese habit</span>}
          {d.coaching_tip && <div className="text-blue-900">💡 {d.coaching_tip}</div>}
        </div>
      )}
    </>
  );
}

// A take scored with a target sound: pass or fail per word, the rest practice.
function QuestionDetails({ r }: { r: QuestionDrillResult }) {
  const verdictClass = (o: QuestionDrillResult["occurrences"][number]) =>
    !o.counts ? "text-gray-500" : o.passed ? "text-green-700" : "text-red-700";
  return (
    <>
      <div className="text-gray-700">
        Target {targetSoundList(r.target_sound).length > 1 ? "phonemes" : "phoneme"} {targetSoundsText(r.target_sound)} · {r.passed_count} of {r.counted} word{r.counted === 1 ? "" : "s"} passed · heard{" "}
        {r.detected_count} of {r.expected_count}
      </div>
      <table className="border-collapse bg-white">
        <thead>
          <tr><th className={cell}>#</th><th className={cell}>Verdict</th><th className={cell}>Word score</th><th className={cell}>Heard</th><th className={cell}>Note</th></tr>
        </thead>
        <tbody>
          {r.occurrences.map((o) => (
            <tr key={o.index}>
              <td className={cell}>{o.index} · {o.target}</td>
              <td className={`${cell} ${verdictClass(o)}`}>{o.grade}</td>
              <td className={cell}>{o.counts && !o.missing ? Math.round(o.score) : "—"}</td>
              <td className={cell}>/{o.heard_phonemes.join(" ")}/</td>
              <td className={cell}>{o.feedback.join(" ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function RepeatDetails({ r }: { r: PhonicsRepeatResult | WordDrillResult | VoicelessRepeatResult }) {
  return (
    <>
      <div className="text-gray-700">
        Heard {r.detected_count}
        {r.expected_count != null && ` of ${r.expected_count}`}
        {r.passed_count != null && ` · ${r.passed_count} passed`}
      </div>
      {r.occurrences.length > 0 && (
        <table className="border-collapse bg-white">
          <thead>
            <tr><th className={cell}>#</th><th className={cell}>Score</th><th className={cell}>Heard</th><th className={cell}>At</th><th className={cell}>Note</th></tr>
          </thead>
          <tbody>
            {r.occurrences.map((o) => (
              <tr key={o.index}>
                <td className={cell}>{o.index}{o.target ? ` · ${o.target}` : ""}</td>
                <td className={`${cell} ${o.missing ? "text-gray-400" : scoreClass(o.score)}`}>
                  {o.missing ? "missing" : `${Math.round(o.score)} (${o.grade})`}
                </td>
                <td className={cell}>/{o.heard_phonemes.join(" ")}/</td>
                <td className={cell}>{(o.start_ms / 1000).toFixed(1)}–{(o.end_ms / 1000).toFixed(1)} s</td>
                <td className={cell}>{o.feedback.join(" ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
