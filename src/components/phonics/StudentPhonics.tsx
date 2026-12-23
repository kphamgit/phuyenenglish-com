import { useEffect, useRef, useState } from "react";
import CustomYoutubePlayer from "../shared/CustomYoutubePlayer";
import { useRecorder } from "../shadowing/useRecorder";
import { type PhonicsAttemptResult, type QuestionDrillResult } from "./phonicsClient";
import { loadPhonicsItems, phonicsItem, playPhonicsItems } from "./phonicsPlayer";
import {
  canScore,
  chantWordOccurrences,
  itemVoices,
  promptVoiceLabel,
  scorePhonicsTake,
  submitPhonicsTake,
  writtenItem,
  type PhonicsPrompt,
} from "./phonicsPrompt";

// The student's side of the teacher's "Send To Students" (Phonics tab): one Play button that plays
// every letter or digraph the teacher sent, one after another, then Record / Stop / Submit to have
// the take scored by PhonicsAnalyser. It's a listening exercise, so the letters are shown (under
// the Play button) only when the teacher ticked "include letters/words"; the result numbers the
// sounds either way. The sounds are fetched on the first Play and kept for the next ones.
export default function StudentPhonics({ prompt, hidden }: { prompt: PhonicsPrompt | null; hidden: boolean }) {
  const urls = useRef(new Map<string, string>()); // "voice:letter" -> blob url (s- and s differ)
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  const [failed, setFailed] = useState(false);
  // The teacher's coaching video: bumped by "Watch the video" to (re)start it.
  const [videoPlayKey, setVideoPlayKey] = useState<number | undefined>(undefined);

  // Raw takes (no loudness normalising), as the phonics scorer expects; the same as the teacher's
  // Phonics tab.
  const { recording, converting, take, error: recorderError, record: startRecording, stop, reset } = useRecorder({ normalize: false });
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
      <div className="w-full max-w-2xl bg-white border-2 border-teal-400 rounded-lg shadow-lg p-6 flex flex-col items-center gap-3 text-center">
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
            {take && (
              <label className="flex w-full items-center gap-3 text-sm text-gray-700">
                Your recording
                <audio key={take.url} src={take.url} controls className="min-w-0 flex-1" />
              </label>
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
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={record}
                disabled={recording || converting || scoring}
                className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white disabled:opacity-50"
              >
                {take ? "Record again" : "Record"}
              </button>
              <button
                onClick={stop}
                disabled={!recording}
                className="px-4 py-2 rounded-md bg-gray-300 hover:bg-gray-400 text-gray-800 disabled:opacity-50"
              >
                Stop
              </button>
              {recording && (
                <span className="flex items-center gap-2 text-sm text-red-600" role="status">
                  <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" />
                  Recording… {several ? "say the sounds in order, with a short pause between them" : "say the sound"}, then click Stop.
                </span>
              )}
              {converting && <span className="text-sm text-gray-600">Preparing your recording…</span>}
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

// A take of an exercise with a target sound: passed when every word with the sound passed. Only
// those words are listed (numbered, so they stay hidden); the rest is practice.
function TargetSoundResult({ result }: { result: QuestionDrillResult }) {
  const words = result.occurrences.filter((o) => o.counts);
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
                <td className="border border-gray-300 px-3 py-1 text-left text-gray-700">{o.feedback.join(" ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {words.length === 1 && words[0].feedback.length > 0 && (
        <p className="m-0 text-sm text-gray-800">{words[0].feedback.join(" ")}</p>
      )}
    </div>
  );
}
