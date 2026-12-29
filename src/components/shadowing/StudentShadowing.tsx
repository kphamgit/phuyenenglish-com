import { useEffect, useRef, useState } from "react";
import CloseCorner from "../shared/CloseCorner";
import RecordButton from "../questions/RecordButton";
import api from "../../api";
import { EvaluationView } from "./EvaluationView";
import { TargetedSentence } from "./TargetedSentence";
import type { EvaluationResult, ShadowingPrompt } from "./evaluation";
import { useRecorder } from "./useRecorder";

// Student side of Shadowing: the exercise the teacher sent (HomeStudent receives the
// "shadowing_prompt" ws message, keeps it and passes it here, keyed by its shadowing_id so a new
// exercise starts clean). Shows the sentence and the reference to play, lets the student record
// themselves repeating it, and Get Score sends the recording to Django (/api/shadowing/assess/,
// scored by VoiceAnalyzer_Claude with the teacher's options) and shows the result in the exercise's
// place. Only Submit (in the result) hands the take in (/api/shadowing/submit/): the teacher then
// gets it, and Retry goes away. The Phonics view (StudentPhonics) works the same way.
// "No assessments" (prompt.no_assessment, the teacher scores by ear): no Get Score; Submit sends the
// recording straight to the teacher (/api/shadowing/submit/ without a take token).

// Shown under the sentence when it has links, in place of "Connected words: link them smoothly:" and
// the list of linked pairs (the arches in the sentence show them).
// Also the quiz's Shadowing questions' note.
export const CONNECTED_NOTE =
    "Các âm nối như : zờ, chờ, chìz, zìz, zo/za.., không phát âm rõ và mạnh như tiếng Việt mà phát âm nhẹ nhàng, lướt qua chữ sau.";

export default function StudentShadowing({ prompt, hidden = false, onClose }: { prompt: ShadowingPrompt | null; hidden?: boolean; onClose?: () => void }) {
    const { recording, converting, take, error: recorderError, record: startRecording, stop, reset } = useRecorder();
    const [assessing, setAssessing] = useState(false);
    const [result, setResult] = useState<EvaluationResult | null>(null);
    const [submitError, setSubmitError] = useState<string | null>(null);
    // Get Score's one-time token: Submit (in the result view) hands that scored take in to the teacher.
    const [takeToken, setTakeToken] = useState<string | null>(null);
    const [handIn, setHandIn] = useState<"idle" | "sending" | "sent">("idle");
    const error = recorderError ?? submitError;
    // The take transcribed by /api/speech-to-text/ as soon as it's recorded (url: the take it's for).
    // Shown in the result after the analyzer's Whisper transcript, or under the recording when
    // there's no assessment.
    const [stt, setStt] = useState<{ url: string; text: string | null; error?: boolean } | null>(null);
    // The same transcription as a promise (null when it failed), so Submit can wait for it and send
    // it to the teacher.
    const sttPromise = useRef<{ url: string; promise: Promise<string | null> } | null>(null);

    useEffect(() => {
        if (!take) {
            setStt(null);
            return;
        }
        let cancelled = false; // a newer take (or leaving) drops this answer
        setStt({ url: take.url, text: null });
        const form = new FormData();
        form.append("audio", take.wav, "recording.wav");
        const promise = api.post<{ transcription?: string }>("/api/speech-to-text/", form)
            .then((res) => {
                const text = res.data.transcription ?? "";
                if (!cancelled) setStt({ url: take.url, text });
                return text;
            })
            .catch((err) => {
                console.error("StudentShadowing: speech-to-text failed:", err);
                if (!cancelled) setStt({ url: take.url, text: null, error: true });
                return null;
            });
        sttPromise.current = { url: take.url, promise };
        return () => {
            cancelled = true;
        };
    }, [take]);

    const sttText =
        !stt ? undefined : stt.error ? (
            <span className="text-red-600">Couldn't transcribe the recording.</span>
        ) : stt.text === null ? (
            <span className="text-gray-500">Transcribing…</span>
        ) : stt.text === "" ? (
            <span className="text-gray-500">(nothing heard)</span>
        ) : (
            <>
                <span className="font-normal text-gray-500">OpenAI:</span> {stt.text}
            </>
        );

    // Submit: the OpenAI transcription of this take, for the teacher (waits for it if still
    // running; left out if it failed).
    const appendTranscription = async (form: FormData, url: string) => {
        const pending = sttPromise.current;
        const text = pending && pending.url === url ? await pending.promise : null;
        if (text) form.append("openai_transcription", text);
    };

    // A new take replaces the scores of the previous one.
    const record = () => {
        setResult(null);
        setSubmitError(null);
        setTakeToken(null);
        setHandIn("idle");
        void startRecording();
    };

    // Get Score: scored for the student only; nothing reaches the teacher until Submit.
    const getScore = async () => {
        if (!prompt || !take || assessing) return;
        setAssessing(true);
        setSubmitError(null);
        try {
            const form = new FormData();
            form.append("shadowing_id", prompt.shadowing_id);
            form.append("recorded_file", take.wav, "recording.wav");
            const res = await api.post("/api/shadowing/assess/", form);
            const { take_token, ...evaluation } = res.data as EvaluationResult & { take_token?: string };
            setTakeToken(take_token ?? null);
            setResult(evaluation as EvaluationResult);
        } catch (err) {
            console.error("StudentShadowing: assessment failed:", err);
            const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
            setSubmitError(message ?? "Scoring your recording failed. Please try again.");
        } finally {
            setAssessing(false);
        }
    };

    // Submit: the scored take (the same recording) is kept and the teacher's Speaking tab gets it.
    const submit = async () => {
        if (!prompt || !take || !takeToken || handIn !== "idle") return;
        setHandIn("sending");
        setSubmitError(null);
        try {
            const form = new FormData();
            form.append("shadowing_id", prompt.shadowing_id);
            form.append("take_token", takeToken);
            form.append("recorded_file", take.wav, "recording.wav");
            await appendTranscription(form, take.url);
            await api.post("/api/shadowing/submit/", form);
            setHandIn("sent");
        } catch (err) {
            console.error("StudentShadowing: submitting failed:", err);
            const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
            setSubmitError(message ?? "Submitting your recording failed. Please try again.");
            setHandIn("idle");
        }
    };

    // No assessments: Submit hands the recording in unscored (no token needed).
    const submitUnscored = async () => {
        if (!prompt || !take || handIn !== "idle") return;
        setHandIn("sending");
        setSubmitError(null);
        try {
            const form = new FormData();
            form.append("shadowing_id", prompt.shadowing_id);
            form.append("recorded_file", take.wav, "recording.wav");
            await appendTranscription(form, take.url);
            await api.post("/api/shadowing/submit/", form);
            setHandIn("sent");
        } catch (err) {
            console.error("StudentShadowing: submitting failed:", err);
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
        setTakeToken(null);
        setHandIn("idle");
    };

    if (!prompt || hidden) return null;

    // Once scored, the result takes the exercise's place; Retry brings the exercise back.
    if (result) {
        return (
            <div className="flex flex-col items-center my-4">
                <div className="relative w-full max-w-4xl bg-teal-50 border-2 border-teal-400 rounded-lg shadow-lg p-6 flex flex-col gap-3">
                    {onClose && <CloseCorner onClose={onClose} />}
                    <p className="text-xs uppercase tracking-wide text-teal-700 font-semibold text-center">
                        Shadowing: your result
                    </p>
                    <StudentResult result={result} speechToText={sttText} />
                    {take && (
                        <label className="flex items-center gap-3 text-sm text-gray-700">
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
                            disabled={handIn !== "idle" || !takeToken}
                            className="px-5 py-2 rounded-md bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {handIn === "sending" ? "Submitting…" : handIn === "sent" ? "Submitted" : "Submit"}
                        </button>
                    </div>
                    {handIn === "sent" && <p className="text-center text-sm text-green-700">✓ Sent to your teacher.</p>}
                    {submitError && <p className="text-red-600 text-center" role="alert">⚠️ {submitError}</p>}
                </div>
            </div>
        );
    }

    const speaking = prompt.mode === "speaking";
    const noAssessment = prompt.no_assessment === true;
    // Once an unscored take is handed in it's final: no recording again.
    const handedIn = noAssessment && handIn === "sent";

    return (
        <div className="flex flex-col items-center my-4">
            <div className="relative w-full max-w-4xl bg-teal-50 border-2 border-teal-400 rounded-lg shadow-lg p-6 flex flex-col gap-3">
                {onClose && <CloseCorner onClose={onClose} />}
                <p className="text-xs uppercase tracking-wide text-teal-700 font-semibold text-center">
                    {speaking
                        ? "Speaking: say the sentence"
                        : prompt.audio_url ? "Shadowing: listen, then repeat" : "Shadowing: say the sentence"}
                    {/* The teacher scores this one by ear ("No assessments"): no Get Score. */}
                    {noAssessment && <> · <span className="text-red-600">No scoring</span></>}
                </p>
                {/* No reference voice for a connected-speech-only exercise. */}
                {!speaking && prompt.audio_url && <ReferencePlayButton src={prompt.audio_url} />}
                {/* Speaking: no help beyond the sentence and its stress marks: no Vietnamese
                    pronunciation code and no linking arches / helper words (Django leaves them
                    out too; this also covers an older server that still sends them). */}
                <TargetedSentence
                    sentence={prompt.sentence}
                    stressWords={prompt.stress_words}
                    connectedWords={speaking ? undefined : prompt.connected_words}
                    helperWords={speaking ? undefined : prompt.helper_words}
                    sentenceViet={speaking ? undefined : prompt.sentence_viet}
                    sentenceVietWords={speaking ? undefined : prompt.sentence_viet_words}
                    vietWords={prompt.viet_words ?? undefined}
                    connectedNote={CONNECTED_NOTE}
                    layout="table"
                    className="text-xl font-bold text-teal-900 leading-loose text-center"
                />

                <div className="w-full">
                    <RecordButton
                      recording={recording}
                      canStart={!(converting || assessing || handIn !== "idle")}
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
                    <div className="flex flex-col gap-2">
                        <label className="flex items-center gap-3 text-sm text-gray-700">
                            Your recording
                            <audio key={take.url} src={take.url} controls className="min-w-0 flex-1" />
                        </label>
                        {noAssessment && sttText !== undefined && (
                            <p className="text-sm text-gray-700">
                                Speech-to-text: <span className="font-semibold text-gray-900">{sttText}</span>
                            </p>
                        )}
                        {noAssessment ? (
                            <button
                                onClick={() => void submitUnscored()}
                                disabled={handIn !== "idle"}
                                className="self-center px-5 py-2 rounded-md bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {handIn === "sending" ? "Submitting…" : handIn === "sent" ? "Submitted" : "Submit"}
                            </button>
                        ) : (
                            <button
                                onClick={() => void getScore()}
                                disabled={assessing}
                                className="self-center px-5 py-2 rounded-md bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-50"
                            >
                                {assessing ? "Scoring… (this can take a few seconds)" : "Get Score"}
                            </button>
                        )}
                    </div>
                )}
                {handedIn && <p className="text-center text-sm text-green-700">✓ Sent to your teacher.</p>}

                {error && <p className="text-red-600 text-center" role="alert">⚠️ {error}</p>}

            </div>
        </div>
    );
}

// The reference audio as a single round Play button (no control bar). Each click plays it from
// the start; while it plays, the button pulses. Also used by the quiz's Shadowing questions.
export function ReferencePlayButton({ src, label = "Play the sentence" }: { src: string; label?: string }) {
    const audio = useRef<HTMLAudioElement>(null);
    const [playing, setPlaying] = useState(false);
    const play = () => {
        const el = audio.current;
        if (!el) return;
        el.currentTime = 0;
        el.play().catch((err) => console.error("StudentShadowing: playing the reference failed:", err));
    };
    return (
        <div className="flex justify-center">
            <audio
                ref={audio}
                src={src}
                preload="auto"
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
            />
            <button
                onClick={play}
                aria-label={label}
                title={label}
                className={`flex h-7 w-7 items-center justify-center rounded-full bg-teal-600 text-white shadow-md hover:bg-teal-700 ${playing ? "animate-pulse" : ""}`}
            >
                {/* A triangle, nudged right so it looks centred in the circle. */}
                <svg viewBox="0 0 24 24" className="ml-0.5 h-3.5 w-3.5" fill="currentColor" aria-hidden>
                    <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z" />
                </svg>
            </button>
        </div>
    );
}

// The student's result: the whole sentence (reference vs. the recording) and the melody of each
// stress word (EvaluationView's student mode; the stress check is shown to the teacher only).
function StudentResult({ result: r, speechToText }: { result: EvaluationResult; speechToText?: React.ReactNode }) {
    return (
        <div className="overflow-x-auto rounded-md border border-teal-300 bg-white p-4 text-sm">
            <EvaluationView result={r} student speechToText={speechToText} />
        </div>
    );
}
