import { Fragment, useEffect, useState } from "react";
import { useWebSocket } from "../context/WebSocketContext";
import type { WebSocketMessageProps } from "../shared/types";
import { PlayButton } from "../shadowing/PlayButton";
import { loadAzureRecording, loadAzureResults, type AzureExercise, type AzureTake } from "./azurePronClient";

// The students' takes of the latest text sent from the Azure Pronunciation Check tab: loaded from
// Django (so a reload keeps them), then added live as "azure_result" ws messages arrive.

const cell = "border border-gray-300 px-2 py-1 align-top";
const scoreClass = (n: number | null | undefined) =>
  n == null ? "text-gray-400" : n >= 80 ? "text-green-700" : n >= 60 ? "text-amber-700" : "text-red-700";
const fmt = (n: number | null | undefined) => (n == null ? "–" : String(Math.round(n)));

const wordClass = (w: { accuracy_score: number | null; error_type: string }) =>
  w.error_type === "Omission" ? "text-gray-400 line-through"
  : w.error_type === "Insertion" ? "text-purple-700 italic"
  : scoreClass(w.accuracy_score);

export default function AzureResults({ azureId }: { azureId?: string }) {
  const { eventEmitter } = useWebSocket();
  const [exercise, setExercise] = useState<AzureExercise | null>(null);
  const [takes, setTakes] = useState<Record<string, AzureTake>>({});
  const [openUser, setOpenUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadAzureResults(azureId)
      .then((data) => {
        setExercise(data.exercise);
        setTakes(Object.fromEntries(data.results.map((t) => [t.user_name, t])));
        setError(null);
      })
      .catch((err) => {
        console.error("AzureResults: loading results failed:", err);
        setError("Couldn't load the students' results.");
      });
  }, [azureId]);

  useEffect(() => {
    const handleMessage = (data: WebSocketMessageProps) => {
      if (data.message_type !== "azure_result") return;
      const take = data.content as AzureTake;
      setTakes((prev) => ({ ...prev, [take.user_name]: take }));
    };
    eventEmitter?.on("message", handleMessage);
    return () => {
      eventEmitter?.off("message", handleMessage);
    };
  }, [eventEmitter]);

  const rows = Object.values(takes)
    .filter((t) => t.azure_id === exercise?.azure_id)
    .sort((a, b) => a.user_name.localeCompare(b.user_name));

  return (
    <fieldset className="flex flex-col gap-2 rounded-md border border-gray-400 p-3">
      <legend className="px-1 text-lg font-semibold text-gray-800">Student results</legend>
      {error && <p className="m-0 text-sm text-red-600">⚠️ {error}</p>}
      {!exercise ? (
        <p className="m-0 text-sm text-gray-600">No text sent yet (in the last 24 hours).</p>
      ) : (
        <>
          <p className="m-0 text-sm text-gray-700">
            “{exercise.reference_text}” · {exercise.language} · {exercise.granularity}
            {exercise.enable_prosody ? " · prosody" : ""} · sent {new Date(exercise.sent_at).toLocaleTimeString()}
          </p>
          {rows.length === 0 ? (
            <p className="m-0 text-sm text-gray-600">No student has recorded yet.</p>
          ) : (
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="text-gray-500">
                  <th className={cell}>Student</th>
                  <th className={cell}>Recording</th>
                  <th className={cell}>Pronunciation</th>
                  <th className={cell}>Accuracy</th>
                  <th className={cell}>Fluency</th>
                  <th className={cell}>Completeness</th>
                  {exercise.enable_prosody && <th className={cell}>Prosody</th>}
                  <th className={cell}>Attempts</th>
                  <th className={cell}>Submitted</th>
                  <th className={cell}></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => {
                  const open = openUser === t.user_name;
                  const s = t.score.scores;
                  return (
                    <Fragment key={t.user_name}>
                      <tr>
                        <td className={`${cell} font-semibold`}>{t.user_name}</td>
                        <td className={cell}>
                          <PlayButton
                            key={`${t.user_name}-${t.attempt}`}
                            label={`${t.user_name}'s recording, attempt ${t.attempt}`}
                            load={() => loadAzureRecording(t)}
                            showTime
                          />
                        </td>
                        {t.score.no_speech ? (
                          <td className={`${cell} text-amber-700`} colSpan={exercise.enable_prosody ? 5 : 4}>No speech heard</td>
                        ) : (
                          <>
                            <td className={`${cell} font-bold ${scoreClass(s?.pronunciation)}`}>{fmt(s?.pronunciation)}</td>
                            <td className={`${cell} ${scoreClass(s?.accuracy)}`}>{fmt(s?.accuracy)}</td>
                            <td className={`${cell} ${scoreClass(s?.fluency)}`}>{fmt(s?.fluency)}</td>
                            <td className={`${cell} ${scoreClass(s?.completeness)}`}>{fmt(s?.completeness)}</td>
                            {exercise.enable_prosody && <td className={`${cell} ${scoreClass(s?.prosody)}`}>{fmt(s?.prosody)}</td>}
                          </>
                        )}
                        <td className={cell}>{t.attempt}</td>
                        <td className={cell}>{new Date(t.submitted_at).toLocaleTimeString()}</td>
                        <td className={cell}>
                          {t.score.words.length > 0 && (
                            <button onClick={() => setOpenUser(open ? null : t.user_name)} className="text-blue-700 underline">
                              {open ? "Hide" : "Words"}
                            </button>
                          )}
                        </td>
                      </tr>
                      {open && (
                        <tr>
                          <td className={cell} colSpan={exercise.enable_prosody ? 10 : 9}>
                            <p className="m-0 mb-1 text-gray-600">Heard: “{t.score.recognized_text || "–"}”</p>
                            <p className="m-0 flex flex-wrap gap-x-2 gap-y-1">
                              {t.score.words.map((w, i) => (
                                <span key={i} className={wordClass(w)} title={w.error_type !== "None" ? w.error_type : undefined}>
                                  {w.word} <span className="text-xs">({fmt(w.accuracy_score)})</span>
                                </span>
                              ))}
                            </p>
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
    </fieldset>
  );
}
