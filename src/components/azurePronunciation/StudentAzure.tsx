import { useState } from "react";
import CloseCorner from "../shared/CloseCorner";
import RecordButton from "../questions/RecordButton";
import { useRecorder } from "../shadowing/useRecorder";
import {
  submitAzureTake,
  type AzurePrompt,
  type AzurePronunciationResult,
} from "./azurePronClient";
import AzureWaveform from "./AzureWaveform";

// A text the teacher sent from the Azure Pronunciation Check tab: the student reads it aloud,
// records, and Get Score sends the take to Django, which scores it with Azure (the teacher's
// settings), saves it and shows it to the teacher. The student's result is only the waveform
// (AzureWaveform, as in the teacher's own check): words shaded by score, labelled as heard.
// Retry records another attempt.

export default function StudentAzure({ prompt, hidden, onClose }: { prompt: AzurePrompt | null; hidden: boolean; onClose?: () => void }) {
  const { recording, converting, take, error: recorderError, record: startRecording, stop, reset } =
    useRecorder({ normalize: true });
  const [scoring, setScoring] = useState(false);
  const [result, setResult] = useState<AzurePronunciationResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const error = recorderError ?? submitError;

  if (!prompt) return null;

  const record = () => {
    setResult(null);
    setSubmitError(null);
    void startRecording();
  };

  const getScore = async () => {
    if (!take || scoring) return;
    setScoring(true);
    setSubmitError(null);
    try {
      setResult((await submitAzureTake(prompt, take.wav)).result);
    } catch (err) {
      console.error("StudentAzure: scoring failed:", err);
      const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
      setSubmitError(message ?? "Scoring your recording failed. Please try again.");
    } finally {
      setScoring(false);
    }
  };

  const retry = () => {
    reset();
    setResult(null);
    setSubmitError(null);
  };

  return (
    <div hidden={hidden} className="flex flex-col items-center my-4">
      <div className="relative w-full max-w-2xl bg-white border-2 border-sky-400 rounded-lg shadow-lg p-6 flex flex-col items-center gap-3 text-center">
        {onClose && <CloseCorner onClose={onClose} />}
        <p className="text-xs uppercase tracking-wide text-sky-700 font-semibold">
          Azure Pronunciation Check · {result ? "your result" : "read aloud, then get your result"}
        </p>
        <p className="m-0 text-2xl font-semibold text-gray-900 leading-relaxed">{prompt.reference_text}</p>

        {result ? (
          <>
            {/* The result is the teacher's waveform view: each word shaded by its score and labelled
                with what Azure heard ("ship" for "sheep"); click a word to hear it. */}
            {result.no_speech ? (
              <p className="m-0 text-amber-800">No speech was heard. Speak louder or closer to the microphone, then try again.</p>
            ) : (
              take && (
                <div className="w-full text-left">
                  <AzureWaveform
                    simple
                    key={take.url}
                    audioUrl={take.url}
                    words={result.words}
                    phonemeAlphabet={result.phoneme_alphabet}
                  />
                </div>
              )
            )}
            <button onClick={retry} className="px-5 py-2 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold">
              Retry
            </button>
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
                  disabled={scoring}
                  className="px-5 py-2 rounded-md bg-sky-600 hover:bg-sky-700 text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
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
