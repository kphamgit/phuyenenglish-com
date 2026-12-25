import { Fragment, useEffect, useState } from "react";
import { useWebSocket } from "../context/WebSocketContext";
import type { WebSocketMessageProps } from "../shared/types";
import { PlayButton } from "../shadowing/PlayButton";
import { isSlowSpeakingTake } from "../slowSpeaking/slowSpeakingClient";
import {
  itemVoices,
  loadPhonicsRecording,
  loadPhonicsResults,
  phonicsVoiceLabel,
  type PhonicsDropdownVoice,
  type PhonicsExercise,
  type PhonicsTake,
  targetSoundList,
  targetSoundsText,
  writtenItem,
} from "./phonicsPrompt";

// Teacher-only, at the bottom of the Phonics tab: each student's latest handed-in take of the
// phonics exercise last sent. Loads the exercise and its takes from Django (so a page refresh keeps
// them), then adds takes live as "phonics_result" ws messages arrive. Like the Speaking tab's
// ShadowingResults.

const cell = "border border-gray-300 px-2 py-1 align-top";
const scoreClass = (n: number) => (n >= 80 ? "text-green-700" : n >= 60 ? "text-amber-700" : "text-red-700");

// One sound of a take. With a target sound: practice, or the word's pass/fail; otherwise its score.
type TakeSound = NonNullable<PhonicsTake["score"]>["sounds"][number];
const soundText = (s: TakeSound) =>
  s.counts === false ? "practice"
  : s.missing || s.score == null ? "not heard"
  : typeof s.passed === "boolean" ? (s.passed ? "✓ passed" : "✗ failed")
  : String(Math.round(s.score));
const soundClass = (s: TakeSound) =>
  s.counts === false || s.missing || s.score == null ? "text-gray-400"
  : typeof s.passed === "boolean" ? (s.passed ? "text-green-700" : "text-red-700")
  : scoreClass(s.score);

// With a target sound: what was heard for it in a counted word, e.g. " · heard /s/". Empty for
// practice, a word not heard, or when not known (takes scored before PhonicsAnalyser reported it).
// Then the speech model's guess, as a hint, when it heard a different sound altogether.
// `takeTarget`: the take's target sound(s) ("z" or "s,z"); a word's own is in s.target_sound.
const heardText = (s: TakeSound, takeTarget: string | undefined) => {
  const own = targetSoundList(takeTarget);
  return heardFor(s, s.target_sound ?? (own.length === 1 ? own[0] : undefined));
};
const heardFor = (s: TakeSound, target: string | undefined) =>
  !target || s.counts === false || s.missing || s.target_heard == null ? ""
  : (s.target_heard === "" ? ` · /${target}/ not heard` : ` · heard /${s.target_heard}/`)
    + (s.model_heard ? ` (model: /${s.model_heard}/?)` : "");

// The exercise as the teacher typed it: "-" only where it was needed ("s-", not "t-").
const exerciseText = (e: PhonicsExercise) => {
  const voices = itemVoices(e);
  return e.letters.map((l, i) => writtenItem(l, voices[i], e.voice)).join(", ");
};

// `phonicsId`: the exercise just sent from this subtab; a new one reloads the list. `voice`: the
// subtab's (English or Vietnamese): before a send, it lists the latest exercise sent with it.
export default function PhonicsResults({ phonicsId, voice }: { phonicsId?: string; voice: PhonicsDropdownVoice }) {
  const { eventEmitter } = useWebSocket();
  const [exercise, setExercise] = useState<PhonicsExercise | null>(null);
  // Latest take per student (any exercise; only the current exercise's are shown).
  const [takes, setTakes] = useState<Record<string, PhonicsTake>>({});
  const [openUser, setOpenUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPhonicsResults(phonicsId, voice)
      .then((data) => {
        setExercise(data.exercise);
        setTakes(Object.fromEntries(data.results.map((t) => [t.user_name, t])));
        setError(null);
      })
      .catch((err) => {
        console.error("PhonicsResults: loading results failed:", err);
        setError("Couldn't load the phonics results.");
      });
  }, [phonicsId, voice]);

  useEffect(() => {
    const handleMessage = (data: WebSocketMessageProps) => {
      if (data.message_type !== "phonics_result") return;
      // Slow Speaking's takes come as "phonics_result" too (teacher only): they're not this tab's.
      if (isSlowSpeakingTake(data.content)) return;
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
    <fieldset className="flex flex-col gap-2 rounded-md border border-gray-400 p-3">
      <legend className="px-1 text-lg font-semibold text-gray-800">Student results</legend>
      {error && <p className="m-0 text-sm text-red-600">⚠️ {error}</p>}
      {!exercise ? (
        <p className="m-0 text-sm text-gray-600">No phonics sounds sent yet (in the last 24 hours).</p>
      ) : (
        <>
          <p className="m-0 text-sm text-gray-700">
            “{exerciseText(exercise)}” · {phonicsVoiceLabel(exercise.voice)}
            {exercise.target_sound && (
              <> · target {targetSoundList(exercise.target_sound).length > 1 ? "phonemes" : "phoneme"} {targetSoundsText(exercise.target_sound)}</>
            )} · sent{" "}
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
                                <span key={i} className={`mr-2 ${soundClass(s)}`}>
                                  {s.target || i + 1}: {soundText(s)}
                                  {heardText(s, t.score?.target_sound)}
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
    </fieldset>
  );
}
