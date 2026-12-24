import { Fragment, useEffect, useState } from "react";
import api from "../../api";
import { useWebSocket } from "../context/WebSocketContext";
import type { WebSocketMessageProps } from "../shared/types";
import { EvaluationView } from "./EvaluationView";
import { PlayButton } from "./PlayButton";
import { RISING_TONE_ENABLED, type ShadowingResult } from "./evaluation";

// Teacher-only: each student's latest score for the current shadowing exercise. Loads the latest
// exercise and its results from Django (so a page refresh keeps them), then adds results live as
// "shadowing_result" ws messages arrive. Self-contained, so it can move elsewhere in the panel.

interface Exercise {
    shadowing_id: string;
    mode?: "shadowing" | "speaking"; // missing on exercises sent before it existed: shadowing
    no_assessment?: boolean; // "No assessments": the recordings come in unscored
    sentence: string;
    voice: string;
    sent_at: string;
    options: {
        targeted_words: string;
        strict_connected_speech: boolean;
        fall_match_ratio: number;
        rise_match_ratio: number;
        link_tolerance?: number; // missing on exercises sent before it existed
        stress_words?: string; // Word Syllables Stress Check words (blank or missing = not checked)
        stress_contrast_ratio?: number;
        melody_min_similarity?: number; // missing on exercises sent before it existed
        stress_source?: "dictionary" | "reference";
    };
}

const pct = (n: number | null | undefined) => (n == null ? "–" : `${n}%`);

// A student's recorded take, fetched through Django with the teacher's login (it's in S3,
// students_shadowing), as a URL the player can use.
async function loadRecording(takeId: number): Promise<string> {
    const res = await api.get(`/api/shadowing/take_recording/${takeId}/`, { responseType: "blob" });
    return URL.createObjectURL(res.data as Blob);
}

// `shadowingId`: the exercise just sent from this page; a new one reloads the list.
// `mode`: the tab's (Shadowing or Speaking); the latest exercise is shown only when it was sent that way.
export default function ShadowingResults({ shadowingId, mode = "shadowing" }: { shadowingId?: string; mode?: "shadowing" | "speaking" }) {
    const { eventEmitter } = useWebSocket();
    const [exercise, setExercise] = useState<Exercise | null>(null);
    // Latest result per student (any exercise; only the current exercise's are shown).
    const [results, setResults] = useState<Record<string, ShadowingResult>>({});
    const [openUser, setOpenUser] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        api.get("/api/shadowing/results/", { params: shadowingId ? { shadowing_id: shadowingId } : {} })
            .then((res) => {
                const loaded = res.data.exercise as Exercise | null;
                setExercise(loaded && (loaded.mode ?? "shadowing") === mode ? loaded : null);
                setResults(Object.fromEntries((res.data.results as ShadowingResult[]).map((r) => [r.user_name, r])));
                setError(null);
            })
            .catch((err) => {
                console.error("ShadowingResults: loading results failed:", err);
                setError("Couldn't load the shadowing results.");
            });
    }, [shadowingId, mode]);

    useEffect(() => {
        const handleMessage = (data: WebSocketMessageProps) => {
            if (data.message_type !== "shadowing_result") return;
            const result = data.content as ShadowingResult;
            setResults((prev) => ({ ...prev, [result.user_name]: result }));
        };
        eventEmitter?.on("message", handleMessage);
        return () => {
            eventEmitter?.off("message", handleMessage);
        };
    }, [eventEmitter]);

    const rows = Object.values(results)
        .filter((r) => r.shadowing_id === exercise?.shadowing_id)
        .sort((a, b) => a.user_name.localeCompare(b.user_name));
    // "No assessments": nothing is scored, so only the recordings are shown (no score columns).
    const scored = !exercise?.no_assessment;
    // Linking is only checked (and shown) when strict connected speech is on (targeted words turn it on).
    const linking = scored && (!exercise || exercise.options.strict_connected_speech || exercise.options.targeted_words.trim() !== "");
    // Word stress is only checked (and shown) when the exercise has stress words.
    const wordStress = scored && (!exercise || (exercise.options.stress_words ?? "").trim() !== "");
    const intonation = scored && RISING_TONE_ENABLED;
    // Word stress itself isn't scored any more: only its melody gets a column.
    const columns = 5 + (scored ? 1 : 0) + (wordStress ? 1 : 0) + (intonation ? 1 : 0) + (linking ? 1 : 0);

    return (
        <div className="flex flex-col gap-2 bg-white rounded-md p-3 border border-gray-300">
            <h4 className="font-bold">Student results</h4>
            {error && <p className="text-sm text-red-600">⚠️ {error}</p>}
            {!exercise ? (
                <p className="text-sm text-gray-600">No {mode === "speaking" ? "speaking" : "shadowing"} exercise sent yet (in the last 24 hours).</p>
            ) : (
                <>
                    <p className="text-sm text-gray-700">
                        “{exercise.sentence}” · sent {new Date(exercise.sent_at).toLocaleTimeString()}
                        {exercise.voice && <> · {exercise.voice}</>}
                        {exercise.options.targeted_words && <> · targeted: {exercise.options.targeted_words}</>}
                        {exercise.options.stress_words && <> · stress words: {exercise.options.stress_words}</>}
                        {!scored && <> · <strong>no assessments</strong> (you score the recordings)</>}
                    </p>
                    {rows.length === 0 ? (
                        <p className="text-sm text-gray-600">No student has submitted yet.</p>
                    ) : (
                        <table className="w-full border-collapse text-sm text-left">
                            <thead>
                                <tr className="text-gray-500">
                                    <th className={cell}>Student</th>
                                    <th className={cell}>Recording</th>
                                    {wordStress && <th className={cell}>Melody</th>}
                                    {scored && <th className={cell}>Pronunciation</th>}
                                    {intonation && <th className={cell}>Intonation</th>}
                                    {linking && <th className={cell}>Linking</th>}
                                    <th className={cell}>Heard</th>
                                    <th className={cell}>Attempts</th>
                                    <th className={cell}></th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((r) => {
                                    // null for an unscored take ("No assessments"): only the recording.
                                    const s = r.evaluation?.summary;
                                    const open = openUser === r.user_name;
                                    return (
                                        <Fragment key={r.user_name}>
                                            <tr>
                                                <td className={`${cell} font-semibold`}>{r.user_name}</td>
                                                <td className={cell}>
                                                    {r.take_id ? (
                                                        <div className="flex items-center gap-2">
                                                            {/* key: a new attempt gets a fresh player */}
                                                            <PlayButton
                                                                key={r.take_id}
                                                                label={`${r.user_name}'s recording, attempt ${r.attempt}`}
                                                                load={() => loadRecording(r.take_id!)}
                                                                showTime
                                                            />
                                                        </div>
                                                    ) : (
                                                        <span className="text-gray-400" title="Not kept (sent before recordings were saved, or the upload failed)">–</span>
                                                    )}
                                                </td>
                                                {wordStress && (
                                                    <td className={`${cell} font-bold`}>
                                                        {pct(r.evaluation?.word_stress_check?.pitch_direction_score_pct)}
                                                    </td>
                                                )}
                                                {scored && <td className={cell}>{pct(s?.pronunciation_score_pct)}</td>}
                                                {intonation && <td className={cell}>{pct(s?.intonation_score_pct)}</td>}
                                                {linking && <td className={cell}>{s?.connected_speech_summary ?? "–"}</td>}
                                                <td className={cell}>
                                                    {/* The analyzer's (Whisper) transcript, then the student page's OpenAI one on its own line. */}
                                                    {scored && <div className="font-mono">{s?.heard_transcript ?? "–"}</div>}
                                                    {r.openai_transcription ? (
                                                        <div>
                                                            <span className="text-gray-500">OpenAI:</span> {r.openai_transcription}
                                                        </div>
                                                    ) : (
                                                        !scored && <span className="text-gray-400">–</span>
                                                    )}
                                                </td>
                                                <td className={cell} title={`Last: ${new Date(r.at).toLocaleTimeString()}`}>{r.attempt}</td>
                                                <td className={cell}>
                                                    {r.evaluation && (
                                                        <button
                                                            onClick={() => setOpenUser(open ? null : r.user_name)}
                                                            className="text-blue-700 hover:underline whitespace-nowrap"
                                                        >
                                                            {open ? "Hide" : "Details"}
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                            {open && r.evaluation && (
                                                <tr>
                                                    <td colSpan={columns} className="p-2 bg-gray-50">
                                                        <EvaluationView result={r.evaluation} teacher hideOverall />
                                                    </td>
                                                </tr>
                                            )}
                                        </Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </>
            )}
        </div>
    );
}

const cell = "border-b border-gray-200 px-2 py-1 align-top";
