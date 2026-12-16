import { useEffect, useRef, useState } from "react";
import { useRecorder } from "../shadowing/useRecorder";
import PhonicsResults from "./PhonicsResults";
import PhonicsScoringNote from "./PhonicsScoringNote";
import { findDefaultPhonicsVideo, loadPhonicsItems, parsePhonicsString, playPhonicsItems } from "./phonicsPlayer";
import {
  fetchPhonicsHealth,
  fetchPhonicsPhonemes,
  fetchPhonicsPronounce,
  fetchPhonicsVideos,
  submitPhonicsAttempt,
  type PhonicsAttemptResult,
  type PhonicsDrillType,
  type PhonicsHealthResponse,
  type PhonicsPhonemesResponse,
  type PhonicsRepeatResult,
  type PhonicsSingleMode,
  type PhonicsSingleResult,
  type PhonicsVideosMap,
  type VoicelessRepeatResult,
  type VoicelessSingleResult,
  type WordDrillResult,
} from "./phonicsClient";
import {
  PHONICS_VOICES,
  SEND_MAX_ITEMS,
  VOICELESS_MARKER,
  itemVoices,
  phonicsVoiceLabel,
  sendLettersProblem,
  sendPhonicsToStudents,
  type PhonicsVoice,
} from "./phonicsPrompt";

// The teacher's Phonics tab: a simple bench for trying the phonics drills of phonicsClient.ts
// (Django's /api/phonics/*, which forwards to VoiceAnalyzer's phonics pipeline). Pick a target and a
// drill, hear the reference, preview its phonemes, record yourself and see the score.

const DRILLS: { value: PhonicsDrillType; label: string; help: string }[] = [
  { value: "single", label: "Single sound / word", help: "Say the target once." },
  { value: "repeat", label: "Repeat", help: "Say the target several times, with a short pause between." },
  { value: "word_drill", label: "Word drill (repeated)", help: "Say a word sequence (e.g. ease, ease, easy) with short pauses — checks final/linking consonants, vowels, and word stress." },
  { value: "voiceless", label: "Voiceless sound", help: "A voiceless sound on its own (p, t, k, f, s, sh, ch, th): air only, no voice." },
  { value: "voiceless_repeat", label: "Voiceless, repeated", help: "The voiceless sound several times, with a short pause between." },
];

const MODES: { value: PhonicsSingleMode; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "letter", label: "Letter sound (/b/)" },
  { value: "letter_name", label: "Letter name (bee)" },
  { value: "word", label: "Word" },
];

// Ready-made tries, one click each.
const PRESETS: { label: string; target: string; drill: PhonicsDrillType; mode?: PhonicsSingleMode; count?: number }[] = [
  { label: "b (letter sound)", target: "b", drill: "single", mode: "letter" },
  { label: "m (letter sound)", target: "m", drill: "single", mode: "letter" },
  { label: "cat (word)", target: "cat", drill: "single", mode: "word" },
  { label: "b × 3", target: "b", drill: "repeat", mode: "letter", count: 3 },
  { label: "ease, ease, easy", target: "ease, ease, easy", drill: "word_drill", mode: "word" },
  { label: "please, please, pleasing", target: "please, please, pleasing", drill: "word_drill", mode: "word" },
  { label: "s (voiceless)", target: "s", drill: "voiceless" },
  { label: "sh (voiceless)", target: "sh", drill: "voiceless" },
  { label: "p × 3 (voiceless)", target: "p", drill: "voiceless_repeat", count: 3 },
];

const isRepeat = (d: PhonicsDrillType) => d === "repeat" || d === "word_drill" || d === "voiceless_repeat";
const isVoiceless = (d: PhonicsDrillType) => d === "voiceless" || d === "voiceless_repeat";

const errorText = (err: unknown, what: string) => {
  const data = (err as { response?: { data?: unknown } }).response?.data;
  const detail =
    data && typeof data === "object" && "error" in data ? String((data as { error: unknown }).error)
    : data && typeof data === "object" && "detail" in data ? String((data as { detail: unknown }).detail)
    : err instanceof Error ? err.message : String(err);
  return `${what} failed: ${detail}`;
};

export default function PhonicsPanel() {
  const [target, setTarget] = useState("b");
  const [drill, setDrill] = useState<PhonicsDrillType>("single");
  const [mode, setMode] = useState<PhonicsSingleMode>("letter");
  const [count, setCount] = useState(3);

  const [health, setHealth] = useState<PhonicsHealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [phonemes, setPhonemes] = useState<PhonicsPhonemesResponse | null>(null);
  const [reference, setReference] = useState<{ url: string; source: string } | null>(null);
  const [busy, setBusy] = useState<"phonemes" | "reference" | "score" | null>(null);
  // Send To Students: letters, digraphs or words (e.g. "z, z, is") and how they should be sounded;
  // an item ending in "-" is voiceless whatever the dropdown says ("s-, s-, miss"). The outcome is
  // shown next to the button.
  const [sendLetters, setSendLetters] = useState("");
  const [sendVoice, setSendVoice] = useState<PhonicsVoice>("voiceless");
  // "include letters/words": the students see them under the Play button (off: listening only).
  const [sendShowLetters, setSendShowLetters] = useState(false);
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
  // "Play string": the teacher hears the input as the students' Play button would play it. Clips are
  // kept (by "voice:letter") for the next plays.
  const stringClips = useRef(new Map<string, string>());
  const [stringState, setStringState] = useState<"idle" | "loading" | "playing">("idle");
  // The exercise last sent from this page (reloads the student results at the bottom).
  const [sentId, setSentId] = useState<string | undefined>(undefined);
  const [result, setResult] = useState<PhonicsAttemptResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { recording, converting, take, error: recorderError, record, stop, reset } = useRecorder({ normalize: false });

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

  // Free the reference clip's object URL when it's replaced or the panel goes away.
  useEffect(() => () => { if (reference) URL.revokeObjectURL(reference.url); }, [reference]);

  // A new target or drill: the old reference, phonemes, take and score no longer apply.
  const clearOutputs = () => {
    setPhonemes(null);
    setReference(null);
    setResult(null);
    setError(null);
    reset();
  };

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setTarget(p.target);
    setDrill(p.drill);
    if (p.mode) setMode(p.mode);
    if (p.count) setCount(p.count);
    clearOutputs();
  };

  const playReference = async () => {
    const t = target.trim();
    if (!t) return;
    setBusy("reference");
    setError(null);
    try {
      const { blob, source } = await fetchPhonicsPronounce(t, isVoiceless(drill) ? "voiceless" : mode);
      const url = URL.createObjectURL(blob);
      setReference({ url, source });
      void new Audio(url).play().catch(() => {});
    } catch (err) {
      setError(errorText(err, "Loading the reference audio"));
    } finally {
      setBusy(null);
    }
  };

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
    if (sendIncludeVideo && !sendVideoUrl.trim()) {
      setSendMessage({ ok: false, text: "Enter the video link, or untick “Include video”." });
      return;
    }
    setSending(true);
    setSendMessage(null);
    try {
      const sent = await sendPhonicsToStudents(sendLetters, sendVoice, sendShowLetters, sendIncludeVideo ? sendVideoUrl : "");
      setSentId(sent.phonics_id);
      // As the teacher would write it: the dropdown's choice, and "-" on the items it made voiceless.
      const voices = itemVoices(sent);
      const items = sent.letters.map((l, i) => (voices[i] === "voiceless" && sent.voice !== "voiceless" ? `${l}${VOICELESS_MARKER}` : l));
      setSendMessage({
        ok: true,
        text: `Sent ${items.join(", ")} (${phonicsVoiceLabel(sent.voice)})${sent.video_id ? " with the video" : ""} to the students.`,
      });
    } catch (err) {
      setSendMessage({ ok: false, text: errorText(err, "Sending") });
    } finally {
      setSending(false);
    }
  };

  const previewPhonemes = async () => {
    const t = target.trim();
    if (!t) return;
    setBusy("phonemes");
    setError(null);
    try {
      setPhonemes(await fetchPhonicsPhonemes(t, mode));
    } catch (err) {
      setError(errorText(err, "Loading the phonemes"));
    } finally {
      setBusy(null);
    }
  };

  const score = async () => {
    const t = target.trim();
    if (!take || !t) return;
    setBusy("score");
    setError(null);
    setResult(null);
    try {
      setResult(
        await submitPhonicsAttempt({
          audio: take.wav,
          target: t,
          drillType: drill,
          mode: isVoiceless(drill) || drill === "word_drill" ? undefined : mode,
          expectedCount:
            drill === "word_drill"
              ? (/[,\s;]+/.test(t) ? undefined : count)
              : isRepeat(drill)
                ? count
                : undefined,
        }),
      );
    } catch (err) {
      setError(errorText(err, "Scoring"));
    } finally {
      setBusy(null);
    }
  };

  const input = "border border-gray-300 rounded px-2 py-1 bg-white";
  const button = "px-3 py-1.5 rounded text-white font-medium disabled:opacity-50";
  const shownError = error ?? recorderError;

  return (
    <div className="flex flex-col gap-3 p-3 mt-[30px] bg-white rounded-b-md">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-gray-800">Phonics</h2>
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

      {/* Ready-made tries */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm text-gray-600">Try:</span>
        {PRESETS.map((p) => (
          <button
            key={p.label}
            onClick={() => applyPreset(p)}
            className="px-2 py-0.5 rounded-full border border-blue-300 bg-blue-50 text-sm text-blue-800 hover:bg-blue-100"
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* The drill */}
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col text-sm text-gray-700">
          Target
          <input
            value={target}
            onChange={(e) => { setTarget(e.target.value); clearOutputs(); }}
            className={`${input} w-28`}
            placeholder="b, sh, cat"
          />
        </label>
        <label className="flex flex-col text-sm text-gray-700">
          Drill
          <select
            value={drill}
            onChange={(e) => { setDrill(e.target.value as PhonicsDrillType); clearOutputs(); }}
            className={input}
          >
            {DRILLS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
        </label>
        {!isVoiceless(drill) && (
          <label className="flex flex-col text-sm text-gray-700">
            Say it as
            <select
              value={mode}
              onChange={(e) => { setMode(e.target.value as PhonicsSingleMode); clearOutputs(); }}
              className={input}
            >
              {MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </label>
        )}
        {isRepeat(drill) && (
          <label className="flex flex-col text-sm text-gray-700">
            Times
            <input
              type="number"
              min={2}
              max={10}
              value={count}
              onChange={(e) => setCount(Math.max(2, Math.min(10, Number(e.target.value) || 2)))}
              className={`${input} w-16`}
            />
          </label>
        )}
      </div>
      <p className="m-0 text-xs text-gray-500">{DRILLS.find((d) => d.value === drill)?.help}</p>

      {/* Reference and phonemes */}
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={playReference} disabled={!target.trim() || busy !== null} className={`${button} bg-teal-600 hover:bg-teal-700`}>
          {busy === "reference" ? "Loading…" : "▶ Play reference"}
        </button>
        {reference && (
          <button onClick={() => void new Audio(reference.url).play().catch(() => {})} className="text-sm underline text-teal-700">
            play again <span className="text-gray-500">({reference.source})</span>
          </button>
        )}
        {!isVoiceless(drill) && (
          <button onClick={previewPhonemes} disabled={!target.trim() || busy !== null} className={`${button} bg-indigo-600 hover:bg-indigo-700`}>
            {busy === "phonemes" ? "Loading…" : "Show phonemes"}
          </button>
        )}
      </div>
      <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={sendToStudents}
          disabled={!sendLetters.trim() || !!sendProblem || sending}
          className={`${button} bg-orange-600 hover:bg-orange-700`}
        >
          {sending ? "Sending…" : "Send To Students"}
        </button>
        <input
          value={sendLetters}
          onChange={(e) => setSendLetters(e.target.value)}
          placeholder="e.g. z, z, is  or  s-, s-, miss"
          aria-label={`Letters, digraphs or words to send, separated by commas, at most ${SEND_MAX_ITEMS}`}
          title={`Separate them with commas, at most ${SEND_MAX_ITEMS}`}
          className={`${input} w-56`}
        />
        <select
          value={sendVoice}
          onChange={(e) => setSendVoice(e.target.value as PhonicsVoice)}
          aria-label="How the sounds are voiced"
          className={input}
        >
          {PHONICS_VOICES.map((v) => (
            <option key={v.value} value={v.value}>{v.label}</option>
          ))}
        </select>
        <button
          onClick={() => void playString()}
          disabled={!sendLetters.trim() || !!sendProblem || stringState !== "idle"}
          className={`${button} bg-teal-600 hover:bg-teal-700`}
        >
          {stringState === "loading" ? "Loading…" : stringState === "playing" ? "Playing…" : "▶ Play string"}
        </button>
        {sendProblem ? (
          <span className="text-sm text-red-700" role="alert">{sendProblem}</span>
        ) : sendMessage && (
          <span className={`text-sm ${sendMessage.ok ? "text-green-700" : "text-red-700"}`}>{sendMessage.text}</span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <label className="flex items-center gap-2 text-sm text-gray-800">
          <input type="checkbox" checked={sendShowLetters} onChange={(e) => setSendShowLetters(e.target.checked)} />
          include letters/words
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
      <p className="m-0 text-sm text-gray-600 leading-relaxed">{PHONICS_VOICES.find((v) => v.value === sendVoice)?.help}</p>
      {/* The "-" marker: per-item voicing in one send. */}
      {/* How many items, and the commas between them. */}
      <p className="m-0 text-sm text-gray-600 leading-relaxed">
        Note: send 1 to {SEND_MAX_ITEMS} letters or words. With more than one, put a comma between them, e.g.{" "}
        <span className="font-semibold text-red-700">"ease"</span>, <span className="font-semibold text-red-700">"ease, easy"</span> or <span className="font-semibold text-red-700">"z, z, ease"</span>. Strings without
        commas, i.e. <span className="font-semibold text-red-700">"z z ease"</span> or with more than {SEND_MAX_ITEMS} words/letters, will not be sent.
        <b>If there's only one item, that item can't be a letter.</b> For example, a string like <b className="text-red-700">"s"</b>,{" "}
        <b className="text-red-700">"ch"</b> or <b className="text-red-700">"z"</b> will be rejected.
      </p>
      <p className="m-0 text-sm text-gray-600 leading-relaxed">
        End an item with <code className="font-semibold text-gray-800">{VOICELESS_MARKER}</code> to make just that
        one voiceless, e.g. <code className="font-semibold text-red-700">"s-, s-, miss"</code> with “English letters &amp;
        words” plays a voiceless s twice, then the word miss — each <code className="font-semibold text-gray-800">-</code> item
        is scored as air-only voiceless and the rest as English letters or words in one take. A{" "}
        <code className="font-semibold text-gray-800">-</code> inside an item is part of it:{" "}
        <code className="font-semibold text-gray-800">sờ-v</code> is a custom sound from PhonicsAnalyser's words folder
        (listed in its custom_phonemes.json), played and scored like a word.
      </p>
      <PhonicsScoringNote />
      </div>
      {phonemes && (
        <div className="text-sm text-gray-800">
          <span className="font-semibold">/{phonemes.phonemes.map((p) => p.ipa).join(" ")}/</span>{" "}
          <span className="text-gray-500">
            ({phonemes.mode}, {phonemes.syllable_count} syllable{phonemes.syllable_count === 1 ? "" : "s"}
            {phonemes.example_word ? `, as in “${phonemes.example_word}”` : ""})
          </span>
          <ul className="m-0 mt-1 pl-5 list-disc">
            {phonemes.phonemes.map((p, i) => <li key={i}><strong>{p.ipa}</strong>: {p.hint}</li>)}
          </ul>
          <Warnings list={phonemes.warnings} />
        </div>
      )}

      {/* Record and score */}
      <div className="flex flex-wrap items-center gap-2 border-t border-gray-200 pt-3">
        <button
          onClick={() => { setResult(null); void record(); }}
          disabled={recording || converting || busy === "score"}
          className={`${button} bg-red-600 hover:bg-red-700`}
        >
          {take ? "Record again" : "● Record"}
        </button>
        <button onClick={stop} disabled={!recording} className="px-3 py-1.5 rounded bg-gray-300 hover:bg-gray-400 text-gray-800 disabled:opacity-50">
          Stop
        </button>
        {recording && <span className="text-sm text-red-600 animate-pulse">Recording… say it, then Stop.</span>}
        {converting && <span className="text-sm text-gray-600">Preparing…</span>}
        {take && !recording && (
          <>
            <audio key={take.url} src={take.url} controls className="h-8" />
            <button onClick={score} disabled={busy !== null || !target.trim()} className={`${button} bg-blue-600 hover:bg-blue-700`}>
              {busy === "score" ? "Scoring…" : "Score it"}
            </button>
          </>
        )}
      </div>

      {shownError && <p className="m-0 text-sm text-red-700">⚠️ {shownError}</p>}
      {result && <ResultView result={result} drill={drill} />}

      {/* The students' handed-in takes (Submit in their Phonics view). */}
      <PhonicsResults phonicsId={sentId} />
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
      {drill === "voiceless" && <VoicelessDetails r={result as VoicelessSingleResult} />}
      {isRepeat(drill) && <RepeatDetails r={result as PhonicsRepeatResult | WordDrillResult | VoicelessRepeatResult} />}

      <details>
        <summary className="cursor-pointer text-xs text-gray-500">Raw reply</summary>
        <pre className="m-0 mt-1 max-h-64 overflow-auto bg-white p-2 text-xs">{JSON.stringify(result, null, 2)}</pre>
      </details>
    </div>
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

function VoicelessDetails({ r }: { r: VoicelessSingleResult }) {
  const d = r.voiceless_diagnostics;
  return (
    <div className="text-gray-700">
      Articulation {Math.round(r.articulation_score)} · voiceless purity {Math.round(r.voiceless_purity_score)} · heard /
      {r.heard_phonemes.join(" ")}/
      {d.throat_vibration_detected && <span className="text-red-700"> · voice in the throat</span>}
      {d.semi_aspirated_detected && <span className="text-amber-700"> · weak puff of air</span>}
      {d.heavy_vowel_detected && <span className="text-red-700"> · added vowel</span>}
      {d.coaching_tip && <div className="text-blue-900">💡 {d.coaching_tip}</div>}
    </div>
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
