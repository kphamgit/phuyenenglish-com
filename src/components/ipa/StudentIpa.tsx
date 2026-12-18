import { useEffect, useRef, useState } from "react";
import CustomYoutubePlayer from "../shared/CustomYoutubePlayer";
import { useRecorder } from "../shadowing/useRecorder";
import {
  loadIpaItems,
  playIpaItems,
  submitIpaAttempt,
  submitIpaTake,
  type IpaDrillResult,
  type IpaPrompt,
} from "./ipaClient";

const scoreClass = (n: number) => (n >= 80 ? "text-green-700" : n >= 60 ? "text-amber-700" : "text-red-700");

export default function StudentIpa({ prompt, hidden }: { prompt: IpaPrompt | null; hidden: boolean }) {
  const urls = useRef(new Map<string, string>());
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  const [failed, setFailed] = useState(false);
  const [videoPlayKey, setVideoPlayKey] = useState<number | undefined>(undefined);

  const { recording, converting, take, error: recorderError, record: startRecording, stop, reset } =
    useRecorder({ normalize: false });
  const [scoring, setScoring] = useState(false);
  const [result, setResult] = useState<IpaDrillResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [handIn, setHandIn] = useState<"idle" | "sending" | "sent">("idle");
  const error = recorderError ?? submitError;

  useEffect(() => {
    const kept = urls.current;
    return () => {
      kept.forEach((url) => URL.revokeObjectURL(url));
      kept.clear();
    };
  }, []);

  if (!prompt) return null;
  const several = prompt.items.length > 1;

  const play = async () => {
    if (state !== "idle") return;
    setFailed(false);
    if (prompt.items.some((it) => !urls.current.has(it))) {
      setState("loading");
      try {
        await loadIpaItems(prompt.items, urls.current);
      } catch (err) {
        console.error("StudentIpa: loading IPA clips failed:", err);
        setFailed(true);
        setState("idle");
        return;
      }
    }
    setState("playing");
    await playIpaItems(prompt.items, urls.current);
    setState("idle");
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
      setResult(await submitIpaAttempt(take.wav, prompt.target, undefined, prompt.target_sound));
    } catch (err) {
      console.error("StudentIpa: scoring failed:", err);
      const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
      setSubmitError(message ?? "Scoring your recording failed. Please try again.");
    } finally {
      setScoring(false);
    }
  };

  const submit = async () => {
    if (!take || !result || handIn !== "idle") return;
    setHandIn("sending");
    setSubmitError(null);
    try {
      await submitIpaTake(prompt, take.wav, result);
      setHandIn("sent");
    } catch (err) {
      console.error("StudentIpa: submitting failed:", err);
      const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
      setSubmitError(message ?? "Submitting your recording failed. Please try again.");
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
      <div className="w-full max-w-2xl bg-white border-2 border-violet-400 rounded-lg shadow-lg p-6 flex flex-col items-center gap-3 text-center">
        <p className="text-xs uppercase tracking-wide text-violet-700 font-semibold">
          {result ? "IPA Training: your result" : "IPA Training: listen, then repeat"}
        </p>
        <button
          onClick={() => void play()}
          disabled={state !== "idle"}
          className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-6 py-3 text-2xl font-bold text-white hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span aria-hidden>{state === "idle" ? "▶" : "…"}</span>
          {state === "loading" ? "Loading" : state === "playing" ? "Playing" : "Play"}
        </button>
        {prompt.show_ipa && (
          <p className="m-0 text-3xl font-bold tracking-wide text-violet-900">
            /{prompt.items.join(", ")}/
          </p>
        )}
        {failed && <p className="text-sm text-red-700">Couldn't load the IPA audio.</p>}
        {prompt.video_id && (
          <div className="flex w-full flex-col items-center gap-2">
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
            <div className="flex w-full flex-col items-center gap-2">
              <p className="m-0">
                <span className={`text-4xl font-bold ${scoreClass(result.overall_score)}`}>
                  {Math.round(result.overall_score)}
                </span>
                <span className="text-gray-600"> / 100 · {result.grade}</span>
              </p>
              {result.feedback.length > 0 && (
                <ul className="m-0 pl-5 list-disc text-left text-sm text-gray-800">
                  {result.feedback.map((f, i) => <li key={i}>{f}</li>)}
                </ul>
              )}
              {several && result.occurrences.length > 0 && (
                <table className="border-collapse text-sm">
                  <tbody>
                    {result.occurrences.map((o, i) => (
                      <tr key={i}>
                        <td className="border border-gray-300 px-3 py-1 font-semibold">
                          {prompt.show_ipa ? `/${o.target}/` : `Item ${i + 1}`}
                        </td>
                        <td className={`border border-gray-300 px-3 py-1 ${o.missing || o.counts === false ? "text-gray-400" : scoreClass(o.score)}`}>
                          {o.counts === false ? "practice" : o.missing ? "not heard" : `${Math.round(o.score)} · ${o.grade}`}
                        </td>
                        <td className="border border-gray-300 px-3 py-1 text-left text-gray-700">
                          {o.feedback.join(" ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            {take && (
              <label className="flex w-full items-center gap-3 text-sm text-gray-700">
                Your recording
                <audio key={take.url} src={take.url} controls className="min-w-0 flex-1" />
              </label>
            )}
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
                className="px-5 py-2 rounded-md bg-violet-600 hover:bg-violet-700 text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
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
                  Recording… {several ? "say each item with a short pause between them" : "say the sound or word"}, then click Stop.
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
                  disabled={scoring}
                  className="px-5 py-2 rounded-md bg-violet-600 hover:bg-violet-700 text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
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
