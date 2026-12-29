import { useEffect, useRef, useState } from "react";
import CloseCorner from "../shared/CloseCorner";
import RecordButton from "../questions/RecordButton";
import { useRecorder } from "../shadowing/useRecorder";
import SlowSpeakingResultView from "./SlowSpeakingResult";
import SlowSpeakingSentence, { SlowSpeakingInstruction } from "./SlowSpeakingSentence";
import {
  isTargetBreak,
  loadWordClips,
  playWords,
  scoreSlowSpeaking,
  submitSlowSpeakingTake,
  type SlowSpeakingPrompt,
  type SlowSpeakingResult,
} from "./slowSpeakingClient";

// The student's side of the teacher's Slow Speaking send: the sentence, the target sounds, an
// optional ▶ Play (the words one by one, as a model), then Record / Get Score / Submit, as Phonics.
export default function StudentSlowSpeaking({ prompt, hidden, onClose }: { prompt: SlowSpeakingPrompt | null; hidden: boolean; onClose?: () => void }) {
  const clips = useRef(new Map<string, string>()); // word -> blob url
  const [playing, setPlaying] = useState<"idle" | "loading" | "playing">("idle");
  const [playFailed, setPlayFailed] = useState(false);
  // Raw takes, unless the teacher sent the sentence with "normalize volume".
  const { recording, converting, take, error: recorderError, record: startRecording, stop, reset } =
    useRecorder({ normalize: !!prompt?.normalize });
  const [scoring, setScoring] = useState(false);
  const [result, setResult] = useState<SlowSpeakingResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [handIn, setHandIn] = useState<"idle" | "sending" | "sent">("idle");
  const error = recorderError ?? submitError;
  // The clips are released when the exercise is replaced (this component is keyed by it).
  useEffect(() => {
    const kept = clips.current;
    return () => {
      kept.forEach((url) => URL.revokeObjectURL(url));
      kept.clear();
    };
  }, []);

  if (!prompt) return null;

  // a teacher's target break ("|", don't link) after word i
  const breakAfter = (i: number) =>
    !!prompt.target_breaks && i < prompt.words.length - 1 && isTargetBreak(prompt.target_breaks, i);

  const play = async () => {
    if (playing !== "idle") return;
    setPlayFailed(false);
    setPlaying("loading");
    try {
      await loadWordClips(prompt.words, clips.current);
    } catch (err) {
      console.error("StudentSlowSpeaking: loading the words failed:", err);
      setPlayFailed(true);
      setPlaying("idle");
      return;
    }
    setPlaying("playing");
    await playWords(prompt.words, clips.current);
    setPlaying("idle");
  };

  const record = () => {
    setResult(null);
    setSubmitError(null);
    setHandIn("idle");
    void startRecording();
  };

  const getScore = async () => {
    if (!take || scoring) return;
    setScoring(true);
    setSubmitError(null);
    try {
      setResult(await scoreSlowSpeaking(take.wav, { exerciseId: prompt.exercise_id }));
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setScoring(false);
    }
  };

  const submit = async () => {
    if (!take || !result || handIn !== "idle") return;
    setHandIn("sending");
    setSubmitError(null);
    try {
      await submitSlowSpeakingTake(prompt, take.wav, result);
      setHandIn("sent");
    } catch (err) {
      setSubmitError((err as Error).message);
      setHandIn("idle");
    }
  };

  const retry = () => {
    reset();
    setResult(null);
    setSubmitError(null);
    setHandIn("idle");
  };

  return (
    <div hidden={hidden} className="flex flex-col items-center my-4">
      <div className="relative w-full max-w-2xl bg-white border-2 border-orange-400 rounded-lg shadow-lg p-6 flex flex-col items-center gap-3 text-center">
        {onClose && <CloseCorner onClose={onClose} />}
        <p className="text-xs uppercase tracking-wide text-orange-700 font-semibold">
          Slow Speaking
        </p>
        <SlowSpeakingSentence words={prompt.words} breakAfter={breakAfter} targetSound={prompt.target_sound} />
        {/* The instruction and Listen are for before a try: hidden while a result shows (Retry brings them back). */}
        {!result && <SlowSpeakingInstruction targetSound={prompt.target_sound} />}
        {!result && prompt.listen_first && (
          <button
            onClick={() => void play()}
            disabled={playing !== "idle" || recording}
            className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-5 py-2 text-xl font-bold text-white hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span aria-hidden>{playing === "idle" ? "▶" : "…"}</span>
            {playing === "loading" ? "Loading" : playing === "playing" ? "Playing" : "Listen"}
          </button>
        )}
        {playFailed && <p className="text-sm text-red-700">Couldn't load the words.</p>}

        {result ? (
          // The result: a section of its own, on a light background, under the working part.
          <section aria-label="Your result" className="w-full mt-2 rounded-lg border border-sky-200 bg-sky-50 p-4 flex flex-col items-center gap-3">
            <SlowSpeakingResultView result={result} audioUrl={take?.url} />
            <div className="flex flex-wrap items-center justify-center gap-3">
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
                className="px-5 py-2 rounded-md bg-orange-600 hover:bg-orange-700 text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {handIn === "sending" ? "Submitting…" : handIn === "sent" ? "Submitted" : "Submit"}
              </button>
            </div>
            {handIn === "sent" && <p className="text-sm text-green-700">✓ Sent to your teacher.</p>}
          </section>
        ) : (
          <>
            <div className="w-full">
              <RecordButton
                recording={recording}
                canStart={!(converting || scoring || playing !== "idle")}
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
                  disabled={scoring}
                  className="px-5 py-2 rounded-md bg-orange-600 hover:bg-orange-700 text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {scoring ? "Scoring… (this can take several seconds)" : "Get Score"}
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
