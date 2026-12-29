import { useEffect, useRef, useState } from "react";
import CloseCorner from "../shared/CloseCorner";
import RecordButton from "../questions/RecordButton";
import CustomYoutubePlayer from "../shared/CustomYoutubePlayer";
import AzureWaveform from "../azurePronunciation/AzureWaveform";
import type { AzureWordResult } from "../azurePronunciation/azurePronClient";
import { useRecorder } from "../shadowing/useRecorder";
import { type PhonicsAttemptResult, type QuestionDrillResult, type TargetSoundVerdict } from "./phonicsClient";
import { loadPhonicsItems, phonicsItem, playPhonicsItems } from "./phonicsPlayer";
import {
  canScore,
  chantWordOccurrences,
  itemVoices,
  promptVoiceLabel,
  scorePhonicsTake,
  submitPhonicsTake,
  targetSoundList,
  targetSoundsText,
  writtenItem,
  type PhonicsPrompt,
} from "./phonicsPrompt";

// The student's side of the teacher's "Send To Students" (Phonics tab): one Play button that plays
// every letter or digraph the teacher sent, one after another, then Record / Stop / Submit to have
// the take scored by PhonicsAnalyser. It's a listening exercise, so the letters are shown (under
// the Play button) only when the teacher ticked "include letters/words"; the result numbers the
// sounds either way. The sounds are fetched on the first Play and kept for the next ones.
export default function StudentPhonics({ prompt, hidden, onClose }: { prompt: PhonicsPrompt | null; hidden: boolean; onClose?: () => void }) {
  const urls = useRef(new Map<string, string>()); // "voice:letter" -> blob url (s- and s differ)
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  const [failed, setFailed] = useState(false);
  // The teacher's coaching video: bumped by "Watch the video" to (re)start it.
  const [videoPlayKey, setVideoPlayKey] = useState<number | undefined>(undefined);

  // Raw takes (no loudness normalising), unless the teacher sent the exercise with "normalize volume".
  const { recording, converting, take, error: recorderError, record: startRecording, stop, reset } =
    useRecorder({ normalize: !!prompt?.normalize });
  const [scoring, setScoring] = useState(false);
  const [result, setResult] = useState<PhonicsAttemptResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // Submit (in the result view) hands the scored take in to the teacher.
  const [handIn, setHandIn] = useState<"idle" | "sending" | "sent">("idle");
  const error = recorderError ?? submitError;

  // The blob urls are released when the exercise is replaced (this component is keyed by it).
  useEffect(() => {
    const kept = urls.current;
    return () => {
      kept.forEach((url) => URL.revokeObjectURL(url));
      kept.clear();
    };
  }, []);

  if (!prompt) return null;
  // Each item with its own voicing: "s-" (voiceless) and "s" are different sounds.
  const items = itemVoices(prompt).map((voice, i) => phonicsItem(prompt.letters[i], voice));
  const several = items.length > 1;
  const scorable = canScore(prompt);

  const play = async () => {
    if (state !== "idle") return;
    setFailed(false);
    if (items.some((it) => !urls.current.has(it.key))) {
      setState("loading");
      try {
        await loadPhonicsItems(items, urls.current);
      } catch (err) {
        console.error("StudentPhonics: loading the sounds failed:", err);
        setFailed(true);
        setState("idle");
        return;
      }
    }
    setState("playing");
    await playPhonicsItems(items, urls.current);
    setState("idle");
  };

  // A new take replaces the score of the previous one.
  const record = () => {
    setResult(null);
    setSubmitError(null);
    setHandIn("idle");
    void startRecording();
  };

  // Get Score: PhonicsAnalyser scores the take, for the student only (nothing is kept).
  const getScore = async () => {
    if (!take || scoring || !scorable) return;
    setScoring(true);
    setSubmitError(null);
    try {
      setResult(await scorePhonicsTake(prompt, take.wav));
    } catch (err) {
      console.error("StudentPhonics: scoring failed:", err);
      const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
      setSubmitError(message ?? "Scoring your recording failed. Please try again.");
    } finally {
      setScoring(false);
    }
  };

  // Submit: the recording is saved (S3) and the teacher's Phonics tab gets it with its score.
  const submit = async () => {
    if (!take || !result || handIn !== "idle") return;
    setHandIn("sending");
    setSubmitError(null);
    try {
      await submitPhonicsTake(prompt, take.wav, result);
      setHandIn("sent");
    } catch (err) {
      console.error("StudentPhonics: submitting failed:", err);
      const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
      setSubmitError(message ?? "Submitting your recording failed. Please try again.");
      setHandIn("idle");
    }
  };

  // Retry: clears the recording and its score, so the student records a new take.
  const retry = () => {
    reset();
    setResult(null);
    setSubmitError(null);
    setHandIn("idle");
  };

  return (
    <div hidden={hidden} className="flex flex-col items-center my-4">
      <div className="relative w-full max-w-2xl bg-white border-2 border-teal-400 rounded-lg shadow-lg p-6 flex flex-col items-center gap-3 text-center">
        {onClose && <CloseCorner onClose={onClose} />}
        <p className="text-xs uppercase tracking-wide text-teal-700 font-semibold">
          {result ? "Phonics: your result" : "Phonics: listen, then repeat"}
        </p>
        <p className="text-sm text-gray-600">{promptVoiceLabel(prompt)}</p>
        <button
          onClick={() => void play()}
          disabled={state !== "idle"}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-6 py-3 text-2xl font-bold text-white hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span aria-hidden>{state === "idle" ? "▶" : "…"}</span>
          {state === "loading" ? "Loading" : state === "playing" ? "Playing" : "Play"}
        </button>
        {/* Only when the teacher ticked "include letters/words"; otherwise it's listening only. */}
        {prompt.show_letters && (
          <p className="m-0 text-3xl font-bold tracking-wide text-teal-900">
            {prompt.letters.map((l, i) => writtenItem(l, items[i].voice, prompt.voice)).join(", ")}
          </p>
        )}
        {/* The teacher's Target sound(s): what the take is judged on. */}
        {prompt.target_sound && (
          <p className="m-0 text-base text-gray-800">
            {targetSoundList(prompt.target_sound).length > 1 ? "Target sounds" : "Target sound"}:{" "}
            {targetSoundList(prompt.target_sound).map((t) => (
              <span key={t} className="mr-2 font-mono text-xl font-bold text-teal-800">/{t}/</span>
            ))}
          </p>
        )}
        {failed && <p className="text-sm text-red-700">Couldn't load the sounds.</p>}
        {/* The teacher's "Include video": a coaching video for these sounds. */}
        {prompt.video_id && (
          <div className="flex w-full flex-col items-center gap-2">
            {/* The player has no YouTube controls: this button (re)starts the video from the top;
                clicking the video pauses / resumes it. */}
            <button
              onClick={() => setVideoPlayKey((k) => (k ?? 0) + 1)}
              className="px-4 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
            >
              {videoPlayKey === undefined ? "▶ Watch the video" : "↺ Watch again"}
            </button>
            <CustomYoutubePlayer videoId={prompt.video_id} startTime={0} stopTime={0} playKey={videoPlayKey} maxWidth="560px" />
          </div>
        )}

        {result ? (
          <>
            <PhonicsResult result={result} several={several} />
            {/* The take's waveform, as in the Azure check: each sound or word shaded by its score. */}
            {take && (
              <div className="w-full text-left">
                <AzureWaveform
                  simple
                  key={take.url}
                  audioUrl={take.url}
                  words={phonicsWaveformWords(result, prompt.show_letters ? prompt.letters.map((l, i) => writtenItem(l, items[i].voice, prompt.voice)) : null)}
                  wordsHint={
                    result.drill_type === "question" && result.target_sound
                      ? `Each shaded part is one of your sounds or words. In each scored word, the coloured part is its target sound (${targetSoundsText(result.target_sound).replace(" and ", " or ")}), labelled with what was heard (green: good, red: wrong). Grey: not scored. `
                      : "Each shaded part is one of your sounds or words, coloured by its score (grey: practice, not scored). "
                  }
                />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3">
              {/* Once handed in, the take is final: no Retry. */}
              {handIn !== "sent" && (
                <button
                  onClick={retry}
                  disabled={handIn === "sending"}
                  className="px-5 py-2 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold disabled:opacity-50"
                >
                  Retry
                </button>
              )}
              <button
                onClick={() => void submit()}
                disabled={handIn !== "idle"}
                className="px-5 py-2 rounded-md bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {handIn === "sending" ? "Submitting…" : handIn === "sent" ? "Submitted" : "Submit"}
              </button>
            </div>
            {handIn === "sent" && <p className="text-sm text-green-700">✓ Sent to your teacher.</p>}
          </>
        ) : (
          <>
            <div className="w-full">
              <RecordButton
                recording={recording}
                canStart={!(converting || scoring)}
                hasTake={!!take}
                onStart={record}
                onStop={stop}
                blink
              >
                {recording && (
                  <span className="flex items-center gap-2 text-sm text-red-600" role="status">
                    <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" />
                    Recording…, click to stop
                  </span>
                )}
                {converting && <span className="text-sm text-gray-600">Preparing your recording…</span>}
              </RecordButton>
            </div>
            {take && !recording && (
              <div className="flex w-full flex-col items-center gap-2">
                <label className="flex w-full items-center gap-3 text-sm text-gray-700">
                  Your recording
                  <audio key={take.url} src={take.url} controls className="min-w-0 flex-1" />
                </label>
                <button
                  onClick={() => void getScore()}
                  disabled={scoring || !scorable}
                  className="px-5 py-2 rounded-md bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {scoring ? "Scoring… (this can take a few seconds)" : "Get Score"}
                </button>
              </div>
            )}
          </>
        )}

        {error && <p className="text-red-600" role="alert">⚠️ {error}</p>}
      </div>
    </div>
  );
}

// A take's sounds and words as the Azure waveform's "words": each one's place in the recording,
// labelled and coloured by its score. `letters`: the items' names, when the teacher shows them
// (otherwise they're numbered, so a listening exercise stays one). Lead-in letters of a chant and
// the practice items of a target-sound exercise are grey (no score); a missing one isn't drawn.
// With a target sound, in a scored word whose target sound PhonicsAnalyser placed, only the target
// sound's part is coloured by the verdict and labelled with what was heard; the word is grey.
function phonicsWaveformWords(result: PhonicsAttemptResult, letters: string[] | null): AzureWordResult[] {
  if (!("occurrences" in result)) return [];
  const chant = chantWordOccurrences(result) !== null;
  return result.occurrences.flatMap((o, i) => {
    if (o.missing || o.end_ms <= o.start_ms) return [];
    const name = letters?.[i] ?? `${i + 1}`;
    let score: number | null = o.score;
    let label = `${name} · ${Math.round(o.score)}`;
    if (result.drill_type === "question") {
      const q = o as QuestionDrillResult["occurrences"][number];
      score = q.counts ? (q.passed ? 100 : 0) : null;
      const verdict = q.passed ? "✓" : "✗";
      const targets = q.counts ? wordTargets(q, result.target_sound) : [];
      const placed = targets.filter((t) => t.heard != null && t.span_ms);
      if (placed.length > 0) {
        return targetSoundParts(o.start_ms, o.end_ms, `${name} ${verdict}`, placed.map((t) => ({
          span: t.span_ms as [number, number],
          label: `/${t.heard || "–"}/`,
          score: !t.passed ? 0 : t.status === "unclear" ? 70 : 100,
        })));
      }
      // A wrong target sound shows what was heard ("is ✗ /s/"; "/–/": not heard).
      const wrongHeard = targets
        .filter((t) => t.heard != null && t.heard !== t.sound)
        .map((t) => ` /${t.heard || "–"}/`)
        .join("");
      label = q.counts ? `${name} ${verdict}${wrongHeard}` : name;
    } else if (chant && "mode" in o && o.mode !== "word") {
      score = null;
      label = name;
    }
    return [waveformPart(o.start_ms, o.end_ms, label, score)];
  });
}

function waveformPart(startMs: number, endMs: number, label: string, score: number | null): AzureWordResult {
  return {
    word: label,
    accuracy_score: score,
    error_type: "None",
    prosody_errors: [],
    offset_ms: startMs,
    duration_ms: endMs - startMs,
    syllables: [],
    phonemes: [],
  };
}

// A scored word as overlapping parts: the whole word, grey, with its label ("is ✓"), and on top of
// it each target sound's part, coloured by its verdict and labelled with what was heard ("/z/").
// The waveform stacks the labels when they'd overlap.
function targetSoundParts(
  startMs: number,
  endMs: number,
  wordLabel: string,
  sounds: { span: [number, number]; label: string; score: number }[],
): AzureWordResult[] {
  const parts = sounds.flatMap(({ span: [a, b], label, score }) => {
    const s0 = Math.max(startMs, Math.min(a, endMs));
    const s1 = Math.max(s0, Math.min(b, endMs));
    return s1 > s0 ? [waveformPart(s0, s1, label, score)] : [];
  });
  if (parts.length === 0) {
    return [waveformPart(startMs, endMs, `${wordLabel} ${sounds.map((t) => t.label).join(" ")}`, Math.min(...sounds.map((t) => t.score)))];
  }
  return [waveformPart(startMs, endMs, wordLabel, null), ...parts];
}

// A scored word's verdict per target sound. Older replies have only the word's flat target_* fields,
// about the take's one target sound.
function wordTargets(o: QuestionDrillResult["occurrences"][number], takeTarget: string | null | undefined): TargetSoundVerdict[] {
  if (o.targets && o.targets.length > 0) return o.targets;
  const sound = o.target_sound ?? (targetSoundList(takeTarget).length === 1 ? targetSoundList(takeTarget)[0] : null);
  if (!sound) return [];
  return [{
    sound,
    passed: o.passed,
    status: o.target_status ?? null,
    heard: o.target_heard ?? null,
    model_heard: o.model_heard ?? null,
    span_ms: o.target_span_ms ?? null,
  }];
}

const scoreClass = (n: number) => (n >= 80 ? "text-green-700" : n >= 60 ? "text-amber-700" : "text-red-700");

// The score, the analyser's feedback and, for several sounds, a score per sound (numbered, not
// named, so the letters stay hidden). For letter + word chants (e.g. "z, z, is"), only the word is
// shown: the overall score is the word's (scorePhonicsTake), and so is what Submit hands in.
function PhonicsResult({ result, several }: { result: PhonicsAttemptResult; several: boolean }) {
  if (result.drill_type === "question") return <TargetSoundResult result={result} />;
  const chantWords = chantWordOccurrences(result);
  if (chantWords) {
    if (chantWords.length === 1) {
      const word = chantWords[0];
      return (
        <div className="flex w-full flex-col items-center gap-2">
          <p className="m-0">
            <span className={`text-4xl font-bold ${word.missing ? "text-gray-400" : scoreClass(word.score)}`}>
              {Math.round(word.score)}
            </span>
            <span className="text-gray-600"> / 100 · {word.missing ? "Not heard" : word.grade}</span>
          </p>
          {word.feedback.length > 0 && (
            <ul className="m-0 pl-5 list-disc text-left text-sm text-gray-800">
              {word.feedback.map((f, i) => <li key={i}>{f}</li>)}
            </ul>
          )}
        </div>
      );
    }
    return (
      <div className="flex w-full flex-col items-center gap-2">
        <p className="m-0">
          <span className={`text-4xl font-bold ${scoreClass(result.overall_score)}`}>{Math.round(result.overall_score)}</span>
          <span className="text-gray-600"> / 100 · {result.grade}</span>
        </p>
        <table className="border-collapse text-sm">
          <tbody>
            {chantWords.map((o, i) => (
              <tr key={i}>
                <td className="border border-gray-300 px-3 py-1 font-semibold">Word {i + 1}</td>
                <td className={`border border-gray-300 px-3 py-1 ${o.missing ? "text-gray-400" : scoreClass(o.score)}`}>
                  {o.missing ? "not heard" : `${Math.round(o.score)} · ${o.grade}`}
                </td>
                <td className="border border-gray-300 px-3 py-1 text-left text-gray-700">{o.feedback.join(" ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const occurrences = "occurrences" in result ? result.occurrences : [];
  return (
    <div className="flex w-full flex-col items-center gap-2">
      <p className="m-0">
        <span className={`text-4xl font-bold ${scoreClass(result.overall_score)}`}>{Math.round(result.overall_score)}</span>
        <span className="text-gray-600"> / 100 · {result.grade}</span>
      </p>
      {result.feedback.length > 0 && (
        <ul className="m-0 pl-5 list-disc text-left text-sm text-gray-800">
          {result.feedback.map((f, i) => <li key={i}>{f}</li>)}
        </ul>
      )}
      {several && occurrences.length > 0 && (
        <table className="border-collapse text-sm">
          <tbody>
            {occurrences.map((o, i) => (
              <tr key={i}>
                <td className="border border-gray-300 px-3 py-1 font-semibold">Sound {i + 1}</td>
                <td className={`border border-gray-300 px-3 py-1 ${o.missing ? "text-gray-400" : scoreClass(o.score)}`}>
                  {o.missing ? "not heard" : `${Math.round(o.score)} · ${o.grade}`}
                </td>
                <td className="border border-gray-300 px-3 py-1 text-left text-gray-700">{o.feedback.join(" ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// What was heard for the target sound(s) in one word: "/z/ ✓", "/s/ instead of /z/", "/z/ not heard".
function HeardTargetSound({ o, takeTarget }: { o: QuestionDrillResult["occurrences"][number]; takeTarget: string }) {
  if (o.missing) return <span className="text-gray-500">word not heard</span>;
  const targets = wordTargets(o, takeTarget).filter((t) => t.heard != null);
  if (targets.length === 0) return <span className="text-gray-500">–</span>;
  return (
    <>
      {targets.map((t, i) => (
        <span key={t.sound}>
          {i > 0 && "; "}
          <HeardSound t={t} />
        </span>
      ))}
    </>
  );
}

function HeardSound({ t }: { t: TargetSoundVerdict }) {
  // The speech model's own guess, when it heard a different sound altogether: only a hint.
  const hint = t.model_heard && (
    <span className="ml-1 text-gray-500" title="The speech model's guess: a hint, not part of the score">
      (it may have sounded like <span className="font-mono">/{t.model_heard}/</span>)
    </span>
  );
  if (t.heard === "") return <span className="text-red-700">/{t.sound}/ not heard{hint}</span>;
  if (t.heard !== t.sound) {
    return (
      <span className="text-red-700">
        heard <b className="font-mono">/{t.heard}/</b> instead of <span className="font-mono">/{t.sound}/</span>
        {hint}
      </span>
    );
  }
  return (
    <span className={t.status === "unclear" ? "text-amber-700" : "text-green-700"}>
      heard <b className="font-mono">/{t.heard}/</b> {t.status === "unclear" ? "(not very clear)" : "✓"}
      {hint}
    </span>
  );
}

// A take of an exercise with a target sound: passed when every word with the sound passed. Only
// those words are listed (numbered, so they stay hidden); the rest is practice. Each says what was
// heard for the target sound.
function TargetSoundResult({ result }: { result: QuestionDrillResult }) {
  const words = result.occurrences.filter((o) => o.counts);
  const target = result.target_sound;
  return (
    <div className="flex w-full flex-col items-center gap-2">
      <p className={`m-0 text-3xl font-bold ${result.passed ? "text-green-700" : "text-red-700"}`}>
        {result.passed ? "✓ Passed" : "Try again"}
      </p>
      {words.length > 1 && (
        <table className="border-collapse text-sm">
          <tbody>
            {words.map((o, i) => (
              <tr key={o.index}>
                <td className="border border-gray-300 px-3 py-1 font-semibold">Word {i + 1}</td>
                <td className={`border border-gray-300 px-3 py-1 ${o.passed ? "text-green-700" : "text-red-700"}`}>
                  {o.missing ? "not heard" : o.passed ? "passed" : "failed"}
                </td>
                {target && (
                  <td className="border border-gray-300 px-3 py-1 text-left">
                    <HeardTargetSound o={o} takeTarget={target} />
                  </td>
                )}
                <td className="border border-gray-300 px-3 py-1 text-left text-gray-700">{o.feedback.join(" ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {words.length === 1 && target && (
        <p className="m-0 text-lg">
          <HeardTargetSound o={words[0]} takeTarget={target} />
        </p>
      )}
      {words.length === 1 && words[0].feedback.length > 0 && (
        <p className="m-0 text-sm text-gray-800">{words[0].feedback.join(" ")}</p>
      )}
    </div>
  );
}
