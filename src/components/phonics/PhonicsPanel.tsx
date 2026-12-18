import { useEffect, useRef, useState } from "react";
import { useRecorder } from "../shadowing/useRecorder";
import PhonicsResults from "./PhonicsResults";
import PhonicsScoringNote from "./PhonicsScoringNote";
import { findDefaultPhonicsVideo, loadPhonicsItems, parsePhonicsString, playPhonicsItems } from "./phonicsPlayer";
import {
  fetchPhonicsHealth,
  fetchPhonicsVideos,
  type PhonicsAttemptResult,
  type PhonicsDrillType,
  type PhonicsHealthResponse,
  type PhonicsRepeatResult,
  type PhonicsSingleResult,
  type PhonicsVideosMap,
  type QuestionDrillResult,
  type VoicelessRepeatResult,
  type VoicelessSingleResult,
  type WordDrillResult,
} from "./phonicsClient";
import {
  PHONICS_VOICES,
  SEND_MAX_ITEMS,
  VOICELESS_MARKER,
  fetchTargetSounds,
  itemVoices,
  phonicsDrillFor,
  phonicsVoiceLabel,
  scorePhonicsTake,
  sendLettersProblem,
  sendPhonicsToStudents,
  type PhonicsPrompt,
  type PhonicsVoice,
  type TargetSoundChoice,
} from "./phonicsPrompt";

// The teacher's Phonics tab: send letters/words to the students (Django's /api/phonics/*, which
// forwards to VoiceAnalyzer's phonics pipeline), try the same string yourself and see the score,
// and see the students' handed-in takes.

const isRepeat = (d: PhonicsDrillType) => d === "repeat" || d === "word_drill" || d === "voiceless_repeat";

const errorText = (err: unknown, what: string) => {
  const data = (err as { response?: { data?: unknown } }).response?.data;
  const detail =
    data && typeof data === "object" && "error" in data ? String((data as { error: unknown }).error)
    : data && typeof data === "object" && "detail" in data ? String((data as { detail: unknown }).detail)
    : err instanceof Error ? err.message : String(err);
  return `${what} failed: ${detail}`;
};

export default function PhonicsPanel() {

  const [health, setHealth] = useState<PhonicsHealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [scoring, setScoring] = useState(false);
  // Send To Students: letters, digraphs or words (e.g. "z, z, is") and how they should be sounded;
  // an item ending in "-" is voiceless whatever the dropdown says ("s-, s-, miss"). The outcome is
  // shown next to the button.
  const [sendLetters, setSendLetters] = useState("");
  const [sendVoice, setSendVoice] = useState<PhonicsVoice>("voiceless");
  // "include letters/words": the students see them under the Play button (off: listening only).
  const [sendShowLetters, setSendShowLetters] = useState(false);
  // "Include video": a coaching video (an unlisted YouTube link, say) the students watch with the
  // sounds. Auto-fills from PhonicsAnalyser's assets/phonics/videos.json when the string has one
  // unique letter/digraph sound; can still be edited/overridden manually. Ticked, a link is required.
  const [videos, setVideos] = useState<PhonicsVideosMap | null>(null);
  const [sendIncludeVideo, setSendIncludeVideo] = useState(false);
  const [sendVideoUrl, setSendVideoUrl] = useState("");
  const videoManuallyEdited = useRef(false);
  const [sending, setSending] = useState(false);
  const [sendMessage, setSendMessage] = useState<{ ok: boolean; text: string } | null>(null);
  // Commas between the items and at most SEND_MAX_ITEMS of them, shown as the teacher types.
  const sendProblem = sendLettersProblem(sendLetters);
  // "Target sound": a consonant of the words (English letters & words only). The students' takes are
  // then scored as a Phonics quiz question: only the words with it count, and only it decides.
  // "" = none (every sound scored, as before). The choices are the words' consonants, read from
  // the string half a second after the last keystroke; a choice the string no longer has is none.
  const [targetSound, setTargetSound] = useState("");
  const [soundChoices, setSoundChoices] = useState<{ letters: string; sounds: TargetSoundChoice[] } | null>(null);
  const targetSoundsWanted = sendVoice === "voiced_english" && !!sendLetters.trim() && !sendProblem;
  useEffect(() => {
    if (!targetSoundsWanted) return;
    let live = true;
    const letters = sendLetters;
    const timer = window.setTimeout(() => {
      fetchTargetSounds(letters).then((sounds) => live && setSoundChoices({ letters, sounds }));
    }, 500);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [sendLetters, targetSoundsWanted]);
  const targetChoices = targetSoundsWanted && soundChoices?.letters === sendLetters ? soundChoices.sounds : [];
  // Why the dropdown can't be used right now (it's always shown, greyed out with this reason).
  const targetSoundBlocked =
    sendVoice !== "voiced_english" ? "Only with “English letters & words”."
    : !sendLetters.trim() ? "Type the letters and words first, with at least one word (e.g. z, z, ease)."
    : sendProblem ? "Fix the letters and words first."
    : soundChoices?.letters !== sendLetters ? "Reading the sounds…"
    : targetChoices.length === 0 ? "Add a word (e.g. ease): letters alone have no target sound."
    : null;
  const chosenTarget = targetChoices.some((c) => c.ipa === targetSound) ? targetSound : "";
  // "Play string": the teacher hears the input as the students' Play button would play it. Clips are
  // kept (by "voice:letter") for the next plays.
  const stringClips = useRef(new Map<string, string>());
  const [stringState, setStringState] = useState<"idle" | "loading" | "playing">("idle");
  // The exercise last sent from this page (reloads the student results at the bottom).
  const [sentId, setSentId] = useState<string | undefined>(undefined);
  // Try it myself: the score of the teacher's own take of the Send To Students string, and the
  // drill it was scored with (the one the students' takes get).
  const [result, setResult] = useState<{ score: PhonicsAttemptResult; drill: PhonicsDrillType } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { recording, converting, take, error: recorderError, record, stop } = useRecorder({ normalize: false });

  const checkHealth = () => {
    setHealthError(null);
    fetchPhonicsHealth()
      .then(setHealth)
      .catch((err) => {
        setHealth(null);
        setHealthError(errorText(err, "Checking the phonics server"));
      });
    fetchPhonicsVideos()
      .then(setVideos)
      .catch(() => {});
  };
  useEffect(checkHealth, []);

  // Auto-fill the coaching video URL whenever the phonics string resolves to a single unique
  // letter/digraph sound that has a default URL in PhonicsAnalyser's assets/phonics/videos.json.
  const defaultVideo = findDefaultPhonicsVideo(sendLetters, sendVoice, videos);
  const defaultVideoKey = defaultVideo ? `${defaultVideo.bucket}:${defaultVideo.letter}:${defaultVideo.url}` : "";
  useEffect(() => {
    if (defaultVideo) {
      videoManuallyEdited.current = false;
      setSendVideoUrl(defaultVideo.url);
    } else if (!videoManuallyEdited.current) {
      setSendVideoUrl("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultVideoKey]);

  useEffect(() => {
    const kept = stringClips.current;
    return () => {
      kept.forEach((url) => URL.revokeObjectURL(url));
      kept.clear();
    };
  }, []);

  const playString = async () => {
    if (stringState !== "idle" || sendProblem) return;
    setSendMessage(null);
    try {
      const items = parsePhonicsString(sendLetters, sendVoice);
      if (items.length === 0) return;
      if (items.some((it) => !stringClips.current.has(it.key))) {
        setStringState("loading");
        await loadPhonicsItems(items, stringClips.current);
      }
      setStringState("playing");
      await playPhonicsItems(items, stringClips.current);
    } catch (err) {
      setSendMessage({ ok: false, text: errorText(err, "Playing the string") });
    } finally {
      setStringState("idle");
    }
  };

  const sendToStudents = async () => {
    if (!sendLetters.trim() || sendProblem || sending) return;
    if (sendIncludeVideo && !sendVideoUrl.trim()) {
      setSendMessage({ ok: false, text: "Enter the video link, or untick “Include video”." });
      return;
    }
    setSending(true);
    setSendMessage(null);
    try {
      const sent = await sendPhonicsToStudents(sendLetters, sendVoice, sendShowLetters, sendIncludeVideo ? sendVideoUrl : "", chosenTarget);
      setSentId(sent.phonics_id);
      // As the teacher would write it: the dropdown's choice, and "-" on the items it made voiceless.
      const voices = itemVoices(sent);
      const items = sent.letters.map((l, i) => (voices[i] === "voiceless" && sent.voice !== "voiceless" ? `${l}${VOICELESS_MARKER}` : l));
      setSendMessage({
        ok: true,
        text: `Sent ${items.join(", ")} (${phonicsVoiceLabel(sent.voice)})${sent.target_sound ? `, target sound /${sent.target_sound}/,` : ""}${sent.video_id ? " with the video" : ""} to the students.`,
      });
    } catch (err) {
      setSendMessage({ ok: false, text: errorText(err, "Sending") });
    } finally {
      setSending(false);
    }
  };

  // Try it myself: the take is scored against the Send To Students string, as a student's take of
  // it would be (scorePhonicsTake).
  const score = async () => {
    if (!take || scoring) return;
    let prompt: PhonicsPrompt;
    try {
      const items = parsePhonicsString(sendLetters, sendVoice);
      if (items.length === 0) {
        setError("Type the letters or words in the Send To Students box first.");
        return;
      }
      prompt = {
        phonics_id: "", letters: items.map((it) => it.letter), voices: items.map((it) => it.voice), voice: sendVoice,
        target_sound: chosenTarget || null,
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return;
    }
    setScoring(true);
    setError(null);
    setResult(null);
    try {
      setResult({ score: await scorePhonicsTake(prompt, take.wav), drill: phonicsDrillFor(prompt) });
    } catch (err) {
      setError(errorText(err, "Scoring"));
    } finally {
      setScoring(false);
    }
  };

  const input = "border border-gray-300 rounded px-2 py-1 bg-white";
  const button = "px-3 py-1.5 rounded text-white font-medium disabled:opacity-50";
  const shownError = error ?? recorderError;

  return (
    <div className="flex flex-col gap-3 p-3 mt-[30px] bg-white rounded-b-md">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-gray-800">Phonics</h2>
        {/* The phonics server's readiness (Django → VoiceAnalyzer). */}
        <div className="flex items-center gap-2 text-xs">
          {health ? (
            <span className={health.status === "ok" ? "text-green-700" : "text-amber-700"}>
              Server: {health.status} · model {health.model_loaded ? "loaded" : "loads on first use"}
              {!health.espeak_available && " · eSpeak missing"}
              {!health.ffmpeg_available && " · ffmpeg missing"}
            </span>
          ) : healthError ? (
            <span className="text-red-700">{healthError}</span>
          ) : (
            <span className="text-gray-500">Checking the server…</span>
          )}
          <button onClick={checkHealth} className="underline text-gray-600 hover:text-gray-900">Recheck</button>
        </div>
      </div>

      <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={sendToStudents}
          disabled={!sendLetters.trim() || !!sendProblem || sending}
          className={`${button} bg-orange-600 hover:bg-orange-700`}
        >
          {sending ? "Sending…" : "Send To Students"}
        </button>
        <input
          value={sendLetters}
          onChange={(e) => { setSendLetters(e.target.value); setResult(null); }}
          placeholder="e.g. z, z, is  or  s-, s-, miss"
          aria-label={`Letters, digraphs or words to send, separated by commas, at most ${SEND_MAX_ITEMS}`}
          title={`Separate them with commas, at most ${SEND_MAX_ITEMS}`}
          className={`${input} w-56`}
        />
        <select
          value={sendVoice}
          onChange={(e) => { setSendVoice(e.target.value as PhonicsVoice); setResult(null); }}
          aria-label="How the sounds are voiced"
          className={input}
        >
          {PHONICS_VOICES.map((v) => (
            <option key={v.value} value={v.value}>{v.label}</option>
          ))}
        </select>
        <button
          onClick={() => void playString()}
          disabled={!sendLetters.trim() || !!sendProblem || stringState !== "idle"}
          className={`${button} bg-teal-600 hover:bg-teal-700`}
        >
          {stringState === "loading" ? "Loading…" : stringState === "playing" ? "Playing…" : "▶ Play string"}
        </button>
        {sendProblem ? (
          <span className="text-sm text-red-700" role="alert">{sendProblem}</span>
        ) : sendMessage && (
          <span className={`text-sm ${sendMessage.ok ? "text-green-700" : "text-red-700"}`}>{sendMessage.text}</span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <label className="flex items-center gap-2 text-sm text-gray-800">
          <input type="checkbox" checked={sendShowLetters} onChange={(e) => setSendShowLetters(e.target.checked)} />
          include letters/words
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-800">
          <input
            type="checkbox"
            checked={sendIncludeVideo}
            onChange={(e) => {
              const checked = e.target.checked;
              setSendIncludeVideo(checked);
              if (checked) {
                if (!sendVideoUrl.trim() && defaultVideo) {
                  videoManuallyEdited.current = false;
                  setSendVideoUrl(defaultVideo.url);
                }
                // Refresh videos.json live so edits made while the tab is open apply immediately.
                fetchPhonicsVideos()
                  .then((fresh) => {
                    setVideos(fresh);
                    const matched = findDefaultPhonicsVideo(sendLetters, sendVoice, fresh);
                    if (matched && !videoManuallyEdited.current) {
                      setSendVideoUrl(matched.url);
                    }
                  })
                  .catch(() => {});
              }
            }}
          />
          Include video
        </label>
        {sendIncludeVideo && (
          <>
            <input
              type="url"
              value={sendVideoUrl}
              onChange={(e) => {
                videoManuallyEdited.current = true;
                setSendVideoUrl(e.target.value);
              }}
              placeholder="https://youtu.be/…"
              aria-label="Video URL"
              className={`${input} w-80 text-sm`}
            />
            {defaultVideo && sendVideoUrl.trim() === defaultVideo.url && (
              <span className="text-xs text-teal-700">
                Default for {defaultVideo.bucket} &ldquo;{defaultVideo.letter}&rdquo;
              </span>
            )}
          </>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <label className="flex flex-wrap items-center gap-2 text-sm text-gray-800">
          <b className="text-red-700">Target sound</b>
          <select
            value={chosenTarget}
            onChange={(e) => { setTargetSound(e.target.value); setResult(null); }}
            disabled={!!targetSoundBlocked}
            className={`${input} disabled:opacity-50`}
          >
            <option value="">None (score every sound)</option>
            {targetChoices.map((c) => (
              <option key={c.ipa} value={c.ipa}>
                /{c.ipa}/{c.hint ? ` ${c.hint}` : ""} (in {c.items.join(", ")})
              </option>
            ))}
          </select>
          {targetSoundBlocked && <span className="text-gray-500">{targetSoundBlocked}</span>}
        </label>
        <p className="m-0 text-sm text-gray-600 leading-relaxed">
          {chosenTarget ? (
            <>
              The takes are scored as a Phonics quiz question: only the words with /{chosenTarget}/ count. A word
              fails when the sound is missing or said without voice (“eass” for “ease”); the rest of the word, its
              vowels included, isn't judged. Letters, and words without the sound, are practice. Each word: pass or fail.
            </>
          ) : (
            <>Choose a sound to judge only that sound, as in a Phonics quiz question. With none, every sound gets a score from 0 to 100.</>
          )}
        </p>
      </div>
      <p className="m-0 text-sm text-gray-600 leading-relaxed">{PHONICS_VOICES.find((v) => v.value === sendVoice)?.help}</p>
      {/* The "-" marker: per-item voicing in one send. */}
      {/* How many items, and the commas between them. */}
      <p className="m-0 text-sm text-gray-600 leading-relaxed">
        Note: send 1 to {SEND_MAX_ITEMS} letters or words. With more than one, put a comma between them, e.g.{" "}
        <span className="font-semibold text-red-700">"ease"</span>, <span className="font-semibold text-red-700">"ease, easy"</span> or <span className="font-semibold text-red-700">"z, z, ease"</span>. Strings without
        commas, i.e. <span className="font-semibold text-red-700">"z z ease"</span> or with more than {SEND_MAX_ITEMS} words/letters, will not be sent.
        <b>If there's only one item, that item can't be a letter.</b> For example, a string like <b className="text-red-700">"s"</b>,{" "}
        <b className="text-red-700">"ch"</b> or <b className="text-red-700">"z"</b> will be rejected.
      </p>
      <p className="m-0 text-sm text-gray-600 leading-relaxed">
        End an item with <code className="font-semibold text-gray-800">{VOICELESS_MARKER}</code> to make just that
        one voiceless, e.g. <code className="font-semibold text-red-700">"s-, s-, miss"</code> with “English letters &amp;
        words” plays a voiceless s twice, then the word miss — each <code className="font-semibold text-gray-800">-</code> item
        is scored as air-only voiceless and the rest as English letters or words in one take. A{" "}
        <code className="font-semibold text-gray-800">-</code> inside an item is part of it:{" "}
        <code className="font-semibold text-gray-800">sờ-v</code> is a custom sound from PhonicsAnalyser's words folder
        (listed in its custom_phonemes.json), played and scored like a word.
      </p>
      <PhonicsScoringNote />
      </div>
      {/* Try it myself: record and score your own take. */}
      <fieldset className="flex flex-col gap-2 rounded-md border border-gray-400 p-3">
      <legend className="px-1 text-lg font-semibold text-gray-800">Try it myself</legend>
      <p className="m-0 text-sm text-gray-600">Record the Send To Students string and score it as the students' takes are scored.</p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => { setResult(null); void record(); }}
          disabled={recording || converting || scoring}
          className={`${button} bg-red-600 hover:bg-red-700`}
        >
          {take ? "Record again" : "● Record"}
        </button>
        <button onClick={stop} disabled={!recording} className="px-3 py-1.5 rounded bg-gray-300 hover:bg-gray-400 text-gray-800 disabled:opacity-50">
          Stop
        </button>
        {recording && <span className="text-sm text-red-600 animate-pulse">Recording… say it, then Stop.</span>}
        {converting && <span className="text-sm text-gray-600">Preparing…</span>}
        {take && !recording && (
          <>
            <audio key={take.url} src={take.url} controls className="h-8" />
            <button onClick={score} disabled={scoring || !sendLetters.trim()} className={`${button} bg-blue-600 hover:bg-blue-700`}>
              {scoring ? "Scoring…" : "Score it"}
            </button>
          </>
        )}
      </div>

      {shownError && <p className="m-0 text-sm text-red-700">⚠️ {shownError}</p>}
      {result && <ResultView result={result.score} drill={result.drill} />}
      </fieldset>

      {/* The students' handed-in takes (Submit in their Phonics view). */}
      <PhonicsResults phonicsId={sentId} />
    </div>
  );
}

function Warnings({ list }: { list: string[] | undefined }) {
  if (!list?.length) return null;
  return (
    <ul className="m-0 mt-1 pl-5 list-disc text-xs text-amber-700">
      {list.map((w, i) => <li key={i}>{w}</li>)}
    </ul>
  );
}

const scoreClass = (n: number) => (n >= 80 ? "text-green-700" : n >= 60 ? "text-amber-700" : "text-red-700");
const cell = "border border-gray-200 px-2 py-1 text-left align-top";

// The score: the overall line and feedback, then the drill's own details.
function ResultView({ result, drill }: { result: PhonicsAttemptResult; drill: PhonicsDrillType }) {
  return (
    <div className="flex flex-col gap-2 rounded border border-blue-200 bg-blue-50 p-3 text-sm">
      <div>
        <span className={`text-xl font-bold ${scoreClass(result.overall_score)}`}>{Math.round(result.overall_score)}</span>
        <span className="text-gray-700"> / 100 · grade {result.grade}</span>
        <span className="text-gray-500"> · {(result.audio_duration_ms / 1000).toFixed(1)} s of audio</span>
      </div>
      {result.feedback.length > 0 && (
        <ul className="m-0 pl-5 list-disc text-gray-800">
          {result.feedback.map((f, i) => <li key={i}>{f}</li>)}
        </ul>
      )}
      <Warnings list={result.warnings} />

      {drill === "single" && <SingleDetails r={result as PhonicsSingleResult} />}
      {drill === "voiceless" && <VoicelessDetails r={result as VoicelessSingleResult} />}
      {isRepeat(drill) && <RepeatDetails r={result as PhonicsRepeatResult | WordDrillResult | VoicelessRepeatResult} />}
      {drill === "question" && <QuestionDetails r={result as QuestionDrillResult} />}

      <details>
        <summary className="cursor-pointer text-xs text-gray-500">Raw reply</summary>
        <pre className="m-0 mt-1 max-h-64 overflow-auto bg-white p-2 text-xs">{JSON.stringify(result, null, 2)}</pre>
      </details>
    </div>
  );
}

function SingleDetails({ r }: { r: PhonicsSingleResult }) {
  const d = r.phonics_diagnostics;
  return (
    <>
      <div className="text-gray-700">
        Expected /{r.target_phonemes.join(" ")}/ · heard /{r.heard_phonemes.join(" ")}/
      </div>
      {r.phoneme_scores.length > 0 && (
        <table className="border-collapse bg-white">
          <thead>
            <tr><th className={cell}>Sound</th><th className={cell}>Score</th><th className={cell}>Heard instead</th><th className={cell}>Note</th></tr>
          </thead>
          <tbody>
            {r.phoneme_scores.map((p, i) => (
              <tr key={i}>
                <td className={cell}><strong>{p.phoneme}</strong> <span className="text-gray-500">{p.hint}</span></td>
                <td className={`${cell} ${scoreClass(p.score)}`}>{Math.round(p.score)} <span className="text-gray-500">({p.status})</span></td>
                <td className={cell}>{p.heard_instead ?? "—"}</td>
                <td className={cell}>{p.feedback ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {d && (
        <div className="text-gray-700">
          Letter sound: purity {Math.round(d.purity_score)}, length {Math.round(d.length_score)}
          {d.heavy_vowel_detected && <span className="text-red-700"> · added vowel (“bờ”)</span>}
          {d.vietnamese_habit_detected && <span className="text-red-700"> · Vietnamese habit</span>}
          {d.coaching_tip && <div className="text-blue-900">💡 {d.coaching_tip}</div>}
        </div>
      )}
    </>
  );
}

function VoicelessDetails({ r }: { r: VoicelessSingleResult }) {
  const d = r.voiceless_diagnostics;
  return (
    <div className="text-gray-700">
      Articulation {Math.round(r.articulation_score)} · voiceless purity {Math.round(r.voiceless_purity_score)} · heard /
      {r.heard_phonemes.join(" ")}/
      {d.throat_vibration_detected && <span className="text-red-700"> · voice in the throat</span>}
      {d.semi_aspirated_detected && <span className="text-amber-700"> · weak puff of air</span>}
      {d.heavy_vowel_detected && <span className="text-red-700"> · added vowel</span>}
      {d.coaching_tip && <div className="text-blue-900">💡 {d.coaching_tip}</div>}
    </div>
  );
}

// A take scored with a target sound: pass or fail per word, the rest practice.
function QuestionDetails({ r }: { r: QuestionDrillResult }) {
  const verdictClass = (o: QuestionDrillResult["occurrences"][number]) =>
    !o.counts ? "text-gray-500" : o.passed ? "text-green-700" : "text-red-700";
  return (
    <>
      <div className="text-gray-700">
        Target sound /{r.target_sound}/ · {r.passed_count} of {r.counted} word{r.counted === 1 ? "" : "s"} passed · heard{" "}
        {r.detected_count} of {r.expected_count}
      </div>
      <table className="border-collapse bg-white">
        <thead>
          <tr><th className={cell}>#</th><th className={cell}>Verdict</th><th className={cell}>Word score</th><th className={cell}>Heard</th><th className={cell}>Note</th></tr>
        </thead>
        <tbody>
          {r.occurrences.map((o) => (
            <tr key={o.index}>
              <td className={cell}>{o.index} · {o.target}</td>
              <td className={`${cell} ${verdictClass(o)}`}>{o.grade}</td>
              <td className={cell}>{o.counts && !o.missing ? Math.round(o.score) : "—"}</td>
              <td className={cell}>/{o.heard_phonemes.join(" ")}/</td>
              <td className={cell}>{o.feedback.join(" ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function RepeatDetails({ r }: { r: PhonicsRepeatResult | WordDrillResult | VoicelessRepeatResult }) {
  return (
    <>
      <div className="text-gray-700">
        Heard {r.detected_count}
        {r.expected_count != null && ` of ${r.expected_count}`}
        {r.passed_count != null && ` · ${r.passed_count} passed`}
      </div>
      {r.occurrences.length > 0 && (
        <table className="border-collapse bg-white">
          <thead>
            <tr><th className={cell}>#</th><th className={cell}>Score</th><th className={cell}>Heard</th><th className={cell}>At</th><th className={cell}>Note</th></tr>
          </thead>
          <tbody>
            {r.occurrences.map((o) => (
              <tr key={o.index}>
                <td className={cell}>{o.index}{o.target ? ` · ${o.target}` : ""}</td>
                <td className={`${cell} ${o.missing ? "text-gray-400" : scoreClass(o.score)}`}>
                  {o.missing ? "missing" : `${Math.round(o.score)} (${o.grade})`}
                </td>
                <td className={cell}>/{o.heard_phonemes.join(" ")}/</td>
                <td className={cell}>{(o.start_ms / 1000).toFixed(1)}–{(o.end_ms / 1000).toFixed(1)} s</td>
                <td className={cell}>{o.feedback.join(" ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
