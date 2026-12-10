import { Fragment, useEffect, useState } from "react";
import { useWebSocket } from "../context/WebSocketContext";
import type { WebSocketMessageProps } from "../shared/types";
import { PlayButton } from "../shadowing/PlayButton";
import {
  VOICELESS_MARKER,
  itemVoices,
  loadPhonicsRecording,
  loadPhonicsResults,
  phonicsVoiceLabel,
  type PhonicsExercise,
  type PhonicsTake,
} from "./phonicsPrompt";

// Teacher-only, at the bottom of the Phonics tab: each student's latest handed-in take of the
// phonics exercise last sent. Loads the exercise and its takes from Django (so a page refresh keeps
// them), then adds takes live as "phonics_result" ws messages arrive. Like the Speaking tab's
// ShadowingResults.

const cell = "border border-gray-300 px-2 py-1 align-top";
const scoreClass = (n: number) => (n >= 80 ? "text-green-700" : n >= 60 ? "text-amber-700" : "text-red-700");

// The exercise as the teacher typed it: "-" on the items made voiceless against the dropdown.
const exerciseText = (e: PhonicsExercise) => {
  const voices = itemVoices(e);
  return e.letters.map((l, i) => (voices[i] === "voiceless" && e.voice !== "voiceless" ? `${l}${VOICELESS_MARKER}` : l)).join(", ");
};

// `phonicsId`: the exercise just sent from this page; a new one reloads the list.
export default function PhonicsResults({ phonicsId }: { phonicsId?: string }) {
  const { eventEmitter } = useWebSocket();
  const [exercise, setExercise] = useState<PhonicsExercise | null>(null);
  // Latest take per student (any exercise; only the current exercise's are shown).
  const [takes, setTakes] = useState<Record<string, PhonicsTake>>({});
  const [openUser, setOpenUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPhonicsResults(phonicsId)
      .then((data) => {
        setExercise(data.exercise);
        setTakes(Object.fromEntries(data.results.map((t) => [t.user_name, t])));
        setError(null);
      })
      .catch((err) => {
        console.error("PhonicsResults: loading results failed:", err);
        setError("Couldn't load the phonics results.");
      });
  }, [phonicsId]);

  useEffect(() => {
    const handleMessage = (data: WebSocketMessageProps) => {
      if (data.message_type !== "phonics_result") return;
      const take = data.content as PhonicsTake;
      setTakes((prev) => ({ ...prev, [take.user_name]: take }));
    };
    eventEmitter?.on("message", handleMessage);
    return () => {
      eventEmitter?.off("message", handleMessage);
    };
  }, [eventEmitter]);

  const rows = Object.values(takes)
    .filter((t) => t.phonics_id === exercise?.phonics_id)
    .sort((a, b) => a.user_name.localeCompare(b.user_name));

  return (
    <div className="flex flex-col gap-2 rounded-md border border-gray-300 bg-white p-3">
      <h4 className="m-0 font-bold">Student results</h4>
      {error && <p className="m-0 text-sm text-red-600">⚠️ {error}</p>}
      {!exercise ? (
        <p className="m-0 text-sm text-gray-600">No phonics sounds sent yet (in the last 24 hours).</p>
      ) : (
        <>
          <p className="m-0 text-sm text-gray-700">
            “{exerciseText(exercise)}” · {phonicsVoiceLabel(exercise.voice)} · sent{" "}
            {new Date(exercise.sent_at).toLocaleTimeString()}
          </p>
          {rows.length === 0 ? (
            <p className="m-0 text-sm text-gray-600">No student has submitted yet.</p>
          ) : (
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="text-gray-500">
                  <th className={cell}>Student</th>
                  <th className={cell}>Recording</th>
                  <th className={cell}>Score</th>
                  <th className={cell}>Each sound</th>
                  <th className={cell}>Attempts</th>
                  <th className={cell}>Submitted</th>
                  <th className={cell}></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => {
                  const open = openUser === t.user_name;
                  return (
                    <Fragment key={t.user_name}>
                      <tr>
                        <td className={`${cell} font-semibold`}>{t.user_name}</td>
                        <td className={cell}>
                          {/* key: a new attempt gets a fresh player */}
                          <PlayButton
                            key={`${t.user_name}-${t.attempt}`}
                            label={`${t.user_name}'s recording, attempt ${t.attempt}`}
                            load={() => loadPhonicsRecording(t)}
                            showTime
                          />
                        </td>
                        <td className={cell}>
                          {t.score ? (
                            <span className={`font-bold ${scoreClass(t.score.overall_score)}`}>
                              {Math.round(t.score.overall_score)} <span className="font-normal text-gray-600">· {t.score.grade}</span>
                            </span>
                          ) : (
                            <span className="text-gray-400" title="Not scored">–</span>
                          )}
                        </td>
                        <td className={cell}>
                          {t.score && t.score.sounds.length > 0
                            ? t.score.sounds.map((s, i) => (
                                <span key={i} className={`mr-2 ${s.missing || s.score == null ? "text-gray-400" : scoreClass(s.score)}`}>
                                  {s.target || i + 1}: {s.missing || s.score == null ? "not heard" : Math.round(s.score)}
                                </span>
                              ))
                            : "–"}
                        </td>
                        <td className={cell}>{t.attempt}</td>
                        <td className={cell}>{new Date(t.submitted_at).toLocaleTimeString()}</td>
                        <td className={cell}>
                          {t.score && t.score.feedback.length > 0 && (
                            <button onClick={() => setOpenUser(open ? null : t.user_name)} className="text-blue-700 underline">
                              {open ? "Hide" : "Feedback"}
                            </button>
                          )}
                        </td>
                      </tr>
                      {open && t.score && (
                        <tr>
                          <td className={cell} colSpan={7}>
                            <ul className="m-0 list-disc pl-5 text-gray-800">
                              {t.score.feedback.map((f, i) => <li key={i}>{f}</li>)}
                            </ul>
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
