import { Fragment, useEffect, useRef, useState } from "react";
import { useWebSocket } from "../context/WebSocketContext";
import { PlayButton } from "../shadowing/PlayButton";
import { sendButtonClass } from "../shared/sendButton";
import type { WebSocketMessageProps } from "../shared/types";
import {
  SLOW_MAX_TARGET_SOUNDS,
  fetchSlowSpeakingSounds,
  isSlowSpeakingTake,
  isTargetBreak,
  loadSlowSpeakingRecording,
  loadSlowSpeakingResults,
  loadWordClips,
  playWords,
  sendSlowSpeaking,
  targetSoundsText,
  type SlowSpeakingExercise,
  type SlowSpeakingSounds,
  type SlowSpeakingTake,
} from "./slowSpeakingClient";

// The teacher's Speaking → Slow Speaking tab: a short sentence ("He is happy") the students say
// word by word, a pause after every word. The take passes when every word ending with a target
// sound (/s/, /z/ or /ʃ/) has it right (the Phonics question scorer) and every target pair of words
// (all of them unless the teacher unpicks some, as Shadowing's linked pairs) is separated by a clear
// pause (link_analyzer). Send To Students sends it; Student results lists their handed-in takes, live.
export default function SlowSpeakingPanel() {
  const [sentence, setSentence] = useState("He is happy.");
  const [loaded, setLoaded] = useState<{ sentence: string; sounds?: SlowSpeakingSounds; error?: string } | null>(null);
  const [targets, setTargets] = useState<string[]>([]);
  // The pairs unpicked (not to be said apart), for the words they were unpicked in: a new sentence
  // starts with every pair picked.
  const [unpicked, setUnpicked] = useState<{ words: string; breaks: number[] }>({ words: "", breaks: [] });
  const [listenFirst, setListenFirst] = useState(true);
  const [normalize, setNormalize] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendNote, setSendNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [sentId, setSentId] = useState<string | undefined>(undefined);

  // The sentence's target sounds, half a second after the last keystroke.
  useEffect(() => {
    const text = sentence.trim();
    if (!text) return;
    let live = true;
    const timer = window.setTimeout(() => {
      fetchSlowSpeakingSounds(text)
        .then((sounds) => live && setLoaded({ sentence: text, sounds }))
        .catch((err: Error) => live && setLoaded({ sentence: text, error: err.message }));
    }, 500);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [sentence]);

  const current = loaded && loaded.sentence === sentence.trim() ? loaded : null;
  const offered = current?.sounds?.sounds ?? [];
  // Only the ticked sounds the sentence still ends a word with.
  const chosen = targets.filter((t) => offered.some((s) => s.ipa === t));
  const words = current?.sounds?.words.map((w) => w.word) ?? [];
  const wordsKey = words.join(" ");
  const skipped = unpicked.words === wordsKey ? unpicked.breaks : [];
  const targetBreaks = words.slice(0, -1).map((_, i) => i).filter((i) => !skipped.includes(i));
  const toggleBreak = (i: number) =>
    setUnpicked({ words: wordsKey, breaks: skipped.includes(i) ? skipped.filter((b) => b !== i) : [...skipped, i] });
  const ready = !!current?.sounds && chosen.length > 0 && targetBreaks.length > 0;

  const toggle = (ipa: string, on: boolean) =>
    setTargets((prev) => (on ? [...prev.filter((t) => t !== ipa), ipa].slice(-SLOW_MAX_TARGET_SOUNDS) : prev.filter((t) => t !== ipa)));

  // The model the students hear: the words one by one.
  const clips = useRef(new Map<string, string>());
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const kept = clips.current;
    return () => kept.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  const playModel = async () => {
    const words = current?.sounds?.words.map((w) => w.word);
    if (!words || playing) return;
    setPlaying(true);
    try {
      await loadWordClips(words, clips.current);
      await playWords(words, clips.current);
    } catch (err) {
      console.error("SlowSpeakingPanel: playing the words failed:", err);
    } finally {
      setPlaying(false);
    }
  };

  const send = async () => {
    if (!ready || sending || !current?.sounds) return;
    setSending(true);
    setSendNote(null);
    try {
      const sent = await sendSlowSpeaking(current.sounds.sentence, chosen.join(","), targetBreaks, normalize, listenFirst);
      setSentId(sent.exercise_id);
      setSendNote({ ok: true, text: `Sent “${sent.sentence}”, target ${targetSoundsText(sent.target_sound)}, to the students.` });
    } catch (err) {
      const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
      setSendNote({ ok: false, text: message ?? "Sending failed. Please try again." });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 bg-white rounded-b-md p-4">
      <div>
        <h3 className="m-0 text-lg font-bold">Slow Speaking</h3>
        <p className="m-0 mt-1 text-sm text-gray-600">
          The students say a short sentence <b>slowly, word by word, with a pause after every word</b> (no linking).
          Two checks: each word that <b>ends</b> with a target sound (/s/, /z/ or /ʃ/) must end with it, said right
          (Phonics quiz question scoring: the voice before a /z/, the hiss of an /s/); and each picked pair of words
          must be separated by a clear pause (the linking analyser: “linked ✗” when they run together). Words without
          a target sound at their end, and pairs not picked, are practice.
        </p>
      </div>

      <label className="flex flex-col gap-1">
        <span className="font-semibold">Sentence</span>
        <input
          className="rounded-md border-2 px-2 py-1 text-lg"
          value={sentence}
          onChange={(e) => setSentence(e.target.value)}
          placeholder="e.g. He is happy."
          aria-label="Slow Speaking sentence"
        />
        <span className="text-sm text-gray-600">
          One short sentence, 2 to {current?.sounds?.max_words ?? 6} words, without commas (a final . ! or ? is fine).
        </span>
      </label>
      {sentence.trim() && current?.error && <p className="m-0 text-sm text-red-600" role="alert">{current.error}</p>}

      <div className="flex flex-col gap-1">
        <span className="font-semibold">Target sound{SLOW_MAX_TARGET_SOUNDS > 1 ? "s" : ""} <span className="text-red-600">*</span></span>
        {current?.sounds && offered.length === 0 && (
          <p className="m-0 text-sm text-red-600">No word of this sentence ends with /s/, /z/ or /ʃ/: use another sentence.</p>
        )}
        <div className="flex flex-wrap gap-4">
          {offered.map((s) => (
            <label key={s.ipa} className="flex items-center gap-2">
              <input type="checkbox" checked={chosen.includes(s.ipa)} onChange={(e) => toggle(s.ipa, e.target.checked)} />
              <span className="font-mono text-lg font-bold">/{s.ipa}/</span>
              <span className="text-sm text-gray-600">at the end of {s.words.map((w) => `“${w}”`).join(", ")}</span>
            </label>
          ))}
        </div>
        <span className="text-sm text-gray-600">Up to {SLOW_MAX_TARGET_SOUNDS}. Only the words that end with one of them are scored.</span>
      </div>

      {words.length > 1 && (
        <div className="flex flex-col gap-1">
          <span className="font-semibold">Pairs to say apart (unlinked) <span className="text-red-600">*</span></span>
          <div
            role="group"
            aria-label="Pairs to say apart"
            className={`flex flex-wrap gap-1.5 rounded-md ${targetBreaks.length === 0 ? "outline outline-red-600 p-1" : ""}`}
          >
            {words.slice(0, -1).map((w, i) => {
              const on = !skipped.includes(i);
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => toggleBreak(i)}
                  aria-pressed={on}
                  title={on ? `“${w}” and “${words[i + 1]}” must be said apart. Click to let them link.` : `Click to have “${w}” and “${words[i + 1]}” said apart.`}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-sm ${
                    on ? "border-teal-700 bg-teal-600 text-white hover:bg-teal-700" : "border-gray-400 bg-white text-gray-800 hover:bg-teal-50"
                  }`}
                >
                  {w}
                  <span className={`font-bold ${on ? "text-red-200" : "text-gray-400"}`} aria-hidden>{on ? "|" : "‿"}</span>
                  {words[i + 1]}
                </button>
              );
            })}
          </div>
          <span className="text-sm text-gray-600">
            Click a pair to pick or unpick it; all are picked to start with. Only the picked pairs need a clear pause
            (the students see a | there); the others aren’t checked. At least one.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={listenFirst} onChange={(e) => setListenFirst(e.target.checked)} />
          Let students listen first
          <span className="text-sm text-gray-600">(a Listen button: the words one by one)</span>
        </label>
        <button
          onClick={() => void playModel()}
          disabled={!current?.sounds || playing}
          className="px-3 py-1.5 rounded bg-orange-600 text-white font-medium hover:bg-orange-700 disabled:opacity-50"
        >
          {playing ? "Playing…" : "▶ Hear it"}
        </button>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={normalize} onChange={(e) => setNormalize(e.target.checked)} />
          normalize volume
          <span className="text-sm text-gray-600">(the students' takes are raised to full volume before scoring)</span>
        </label>
        <button onClick={() => void send()} disabled={!ready || sending} className={sendButtonClass(ready)}>
          {sending ? "Sending…" : "Send To Students"}
        </button>
      </div>
      {sendNote && <p className={`m-0 text-sm ${sendNote.ok ? "text-green-700" : "text-red-600"}`}>{sendNote.text}</p>}

      <SlowSpeakingResults exerciseId={sentId} />
    </div>
  );
}

const cell = "border border-gray-300 px-2 py-1 align-top";

// Each student's latest handed-in take of the sentence last sent; new ones arrive live.
function SlowSpeakingResults({ exerciseId }: { exerciseId?: string }) {
  const { eventEmitter } = useWebSocket();
  const [exercise, setExercise] = useState<SlowSpeakingExercise | null>(null);
  const [takes, setTakes] = useState<Record<string, SlowSpeakingTake>>({});
  const [openUser, setOpenUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadSlowSpeakingResults(exerciseId)
      .then((data) => {
        setExercise(data.exercise);
        setTakes(Object.fromEntries(data.results.map((t) => [t.user_name, t])));
        setError(null);
      })
      .catch((err) => {
        console.error("SlowSpeakingResults: loading results failed:", err);
        setError("Couldn't load the Slow Speaking results.");
      });
  }, [exerciseId]);

  useEffect(() => {
    const handleMessage = (data: WebSocketMessageProps) => {
      if (data.message_type !== "phonics_result" || !isSlowSpeakingTake(data.content)) return;
      const take = data.content;
      setTakes((prev) => ({ ...prev, [take.user_name]: take }));
    };
    eventEmitter?.on("message", handleMessage);
    return () => {
      eventEmitter?.off("message", handleMessage);
    };
  }, [eventEmitter]);

  const rows = Object.values(takes)
    .filter((t) => t.exercise_id === exercise?.exercise_id)
    .sort((a, b) => a.user_name.localeCompare(b.user_name));

  return (
    <fieldset className="flex flex-col gap-2 rounded-md border border-gray-400 p-3">
      <legend className="px-1 text-lg font-semibold text-gray-800">Student results</legend>
      {error && <p className="m-0 text-sm text-red-600">⚠️ {error}</p>}
      {!exercise ? (
        <p className="m-0 text-sm text-gray-600">No sentence sent yet (in the last 24 hours).</p>
      ) : (
        <>
          <p className="m-0 text-sm text-gray-700">
            “{exercise.target_breaks
              ? exercise.words.map((w, i) => (i < exercise.words.length - 1 && isTargetBreak(exercise.target_breaks, i) ? `${w} |` : w)).join(" ")
              : exercise.sentence}”
            {" "}· target {targetSoundsText(exercise.target_sound)} · sent {new Date(exercise.sent_at).toLocaleTimeString()}
          </p>
          {rows.length === 0 ? (
            <p className="m-0 text-sm text-gray-600">No student has submitted yet.</p>
          ) : (
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="text-gray-500">
                  <th className={cell}>Student</th>
                  <th className={cell}>Recording</th>
                  <th className={cell}>Result</th>
                  <th className={cell}>Endings</th>
                  <th className={cell}>Pauses</th>
                  <th className={cell}>Attempts</th>
                  <th className={cell}>Submitted</th>
                  <th className={cell}></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => {
                  const open = openUser === t.user_name;
                  const s = t.score;
                  return (
                    <Fragment key={t.user_name}>
                      <tr>
                        <td className={`${cell} font-semibold`}>{t.user_name}</td>
                        <td className={cell}>
                          <PlayButton
                            key={`${t.user_name}-${t.attempt}`}
                            label={`${t.user_name}'s recording, attempt ${t.attempt}`}
                            load={() => loadSlowSpeakingRecording(t)}
                            showTime
                          />
                        </td>
                        <td className={cell}>
                          {s ? (
                            <span className={`font-bold ${s.passed ? "text-green-700" : "text-red-700"}`}>{s.passed ? "Passed" : "Failed"}</span>
                          ) : (
                            <span className="text-gray-400" title="Not scored">–</span>
                          )}
                        </td>
                        <td className={cell}>
                          {s?.words.filter((w) => w.counts).map((w, i) => (
                            <span key={i} className={`mr-2 ${w.passed ? "text-green-700" : "text-red-700"}`}>
                              {w.target} {w.passed ? "✓" : "✗"}
                              {!w.passed && (w.missing ? " (not heard)" : w.target_heard === "" ? " (dropped)" : w.target_heard ? ` (/${w.target_heard}/)` : "")}
                            </span>
                          )) ?? "–"}
                        </td>
                        <td className={cell}>
                          {s?.breaks.filter((b) => b.counts !== false).map((b, i) => (
                            <span key={i} className={`mr-2 ${b.verdict === "separated" ? "text-green-700" : b.verdict === "joined" ? "text-red-700" : "text-gray-500"}`}>
                              {b.pair.replace("_", " | ")} {b.verdict === "separated" ? "✓" : b.verdict === "joined" ? "linked" : "?"}
                              {b.break_ms !== null ? ` ${Math.round(b.break_ms)} ms` : ""}
                            </span>
                          )) ?? "–"}
                        </td>
                        <td className={cell}>{t.attempt}</td>
                        <td className={cell}>{new Date(t.submitted_at).toLocaleTimeString()}</td>
                        <td className={cell}>
                          {s && s.feedback.length > 0 && (
                            <button onClick={() => setOpenUser(open ? null : t.user_name)} className="text-blue-700 underline">
                              {open ? "Hide" : "Feedback"}
                            </button>
                          )}
                        </td>
                      </tr>
                      {open && s && (
                        <tr>
                          <td className={cell} colSpan={8}>
                            <ul className="m-0 list-disc pl-5 text-gray-800">
                              {s.feedback.map((f, i) => <li key={i}>{f}</li>)}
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
