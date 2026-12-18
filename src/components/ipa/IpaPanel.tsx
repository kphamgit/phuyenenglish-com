import { useEffect, useRef, useState } from "react";
import { useRecorder } from "../shadowing/useRecorder";
import IpaResults from "./IpaResults";
import IpaSaveTest from "./IpaSaveTest";
import {
  fetchIpaConfig,
  fetchIpaPreview,
  loadIpaItems,
  playIpaItems,
  sendIpaToStudents,
  submitIpaAttempt,
  type IpaConfigResponse,
  type IpaDrillResult,
  type IpaPreviewResponse,
} from "./ipaClient";

// Common standard IPA symbols that aren't on a regular keyboard (your custom twists from
// assets/ipa/aliases.json are loaded dynamically and shown in their own row above these!).
const STANDARD_IPA_SYMBOLS = [
  "ɪ", "ɛ", "ɑː", "ɔː", "ʊ", "uː", "ɜː", "ɔɪ", "θ", "ð", "ʒ", "dʒ", "ˈ", "ː", ".",
];

const QUICK_PRESETS = [
  "ee",
  "shɪp, sheep",
  "nei-shần",
  "ờ-baot",
  "tee-tchờr",
  "baɪ",
  "gôu",
  "pleez, pleez, ˈpleez-ɪng",
];

const errorText = (err: unknown, what: string) => {
  const data = (err as { response?: { data?: unknown } }).response?.data;
  const detail =
    data && typeof data === "object" && "error" in data ? String((data as { error: unknown }).error)
    : data && typeof data === "object" && "detail" in data ? String((data as { detail: unknown }).detail)
    : err instanceof Error ? err.message : String(err);
  return `${what} failed: ${detail}`;
};

const scoreClass = (n: number) => (n >= 80 ? "text-green-700" : n >= 60 ? "text-amber-700" : "text-red-700");
const cell = "border border-gray-200 px-2 py-1 text-left align-top";

interface TargetSoundChoice {
  ipa: string;
  hint: string | null;
  items: string[]; // the items with the sound
}

// Each sound of the previewed items once, in order of appearance, with the items that have it.
function targetSoundChoices(items: IpaPreviewResponse["items"]): TargetSoundChoice[] {
  const byIpa = new Map<string, TargetSoundChoice>();
  for (const it of items) {
    for (const ph of it.phonemes) {
      const choice = byIpa.get(ph) ?? { ipa: ph, hint: it.hints.find((h) => h.ipa === ph)?.hint ?? null, items: [] };
      if (!choice.items.includes(it.display_text)) choice.items.push(it.display_text);
      byIpa.set(ph, choice);
    }
  }
  return [...byIpa.values()];
}

export default function IpaPanel() {
  const [target, setTarget] = useState("nei-shần");
  const [config, setConfig] = useState<IpaConfigResponse | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [preview, setPreview] = useState<IpaPreviewResponse | null>(null);
  const [showIpa, setShowIpa] = useState(true);
  const [includeVideo, setIncludeVideo] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  // "Include video" fills in the target's default video from PhonicsAnalyser's
  // assets/ipa/videos.json (via the IPA preview), like the Phonics tab does from its own
  // videos.json. A link typed by hand stays unless the new target has a default of its own.
  const [defaultVideoUrl, setDefaultVideoUrl] = useState<string | null>(null);
  const videoManuallyEdited = useRef(false);
  const [sending, setSending] = useState(false);
  const [sendMessage, setSendMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [sentId, setSentId] = useState<string | undefined>(undefined);

  // While "Include video" is ticked: look up the target's default video (debounced while typing;
  // read fresh each time, so edits to videos.json apply without reloading the page).
  useEffect(() => {
    const t = target.trim();
    if (!includeVideo || !t) {
      setDefaultVideoUrl(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetchIpaPreview(t)
        .then((res) => res.video_url ?? null)
        .catch(() => null) // a target that can't be read yet (mid-typing): no default
        .then((url) => {
          if (cancelled) return;
          setDefaultVideoUrl(url);
          if (url) {
            videoManuallyEdited.current = false;
            setVideoUrl(url);
          } else if (!videoManuallyEdited.current) {
            setVideoUrl("");
          }
        });
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [target, includeVideo]);

  // "Target sound": typed by the teacher, any sound, vowel or consonant (e.g. /iː/ in "shɪp, sheep").
  // Only that sound is then judged in the takes, and items without it are practice; "" = every sound
  // judged. The items' sounds from the IPA preview (read 400 ms after the last keystroke) are offered
  // as suggestions and used to warn when no item has the typed sound; the server refuses that too.
  const [targetSound, setTargetSound] = useState("");
  const [sounds, setSounds] = useState<{ target: string; choices: TargetSoundChoice[] } | null>(null);
  useEffect(() => {
    const t = target.trim();
    if (!t) return;
    let live = true;
    const timer = window.setTimeout(() => {
      fetchIpaPreview(t)
        .then((res) => targetSoundChoices(res.items))
        .catch(() => [] as TargetSoundChoice[]) // can't be read yet (mid-typing): no choices
        .then((choices) => live && setSounds({ target: t, choices }));
    }, 400);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [target]);
  const soundChoices = sounds && sounds.target === target.trim() ? sounds.choices : [];
  const chosenTarget = targetSound.normalize("NFC").replace(/\//g, "").trim(); // "/z/" → "z"
  const chosenChoice = soundChoices.find((c) => c.ipa === chosenTarget);
  const soundsKnown = sounds !== null && sounds.target === target.trim() && soundChoices.length > 0;

  const clipCache = useRef(new Map<string, string>());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [playState, setPlayState] = useState<"idle" | "loading" | "playing">("idle");
  const [busy, setBusy] = useState<"preview" | "score" | null>(null);
  const [result, setResult] = useState<IpaDrillResult | null>(null);
  // What `result` was scored with (the box and dropdown may change after), for "Save this test".
  const [scoredWith, setScoredWith] = useState<{ wav: Blob; target: string; targetSound: string | null; at: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { recording, converting, take, error: recorderError, record, stop, reset } =
    useRecorder({ normalize: false });

  const reloadConfig = () => {
    setConfigError(null);
    fetchIpaConfig()
      .then(setConfig)
      .catch((err) => {
        setConfig(null);
        setConfigError(errorText(err, "Loading IPA config"));
      });
  };
  useEffect(reloadConfig, []);

  useEffect(() => {
    const kept = clipCache.current;
    return () => {
      kept.forEach((url) => URL.revokeObjectURL(url));
      kept.clear();
    };
  }, []);

  const insertSymbol = (sym: string) => {
    const el = inputRef.current;
    if (!el) {
      setTarget((prev) => prev + sym);
      return;
    }
    const start = el.selectionStart ?? target.length;
    const end = el.selectionEnd ?? target.length;
    const next = target.slice(0, start) + sym + target.slice(end);
    setTarget(next);
    setPreview(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + sym.length, start + sym.length);
    });
  };

  const previewTarget = async () => {
    const t = target.trim();
    if (!t) return;
    setBusy("preview");
    setError(null);
    try {
      setPreview(await fetchIpaPreview(t));
    } catch (err) {
      setPreview(null);
      setError(errorText(err, "Previewing IPA"));
    } finally {
      setBusy(null);
    }
  };

  const playTarget = async () => {
    const t = target.trim();
    if (!t || playState !== "idle") return;
    setError(null);
    try {
      const items = t.split(/[\s,;]+/).filter(Boolean);
      if (items.length === 0) return;
      if (items.some((it) => !clipCache.current.has(it))) {
        setPlayState("loading");
        await loadIpaItems(items, clipCache.current);
      }
      setPlayState("playing");
      await playIpaItems(items, clipCache.current);
    } catch (err) {
      setError(errorText(err, "Playing IPA audio"));
    } finally {
      setPlayState("idle");
    }
  };

  const sendToStudents = async () => {
    const t = target.trim();
    if (!t || sending) return;
    if (includeVideo && !videoUrl.trim()) {
      setSendMessage({ ok: false, text: "Enter the video link, or untick “Include video”." });
      return;
    }
    setSending(true);
    setSendMessage(null);
    try {
      const sent = await sendIpaToStudents(t, showIpa, includeVideo ? videoUrl : "", chosenTarget);
      setSentId(sent.ipa_id);
      setSendMessage({
        ok: true,
        text: `Sent /${sent.items.join(", ")}/${sent.target_sound ? `, target sound /${sent.target_sound}/,` : ""}${sent.video_id ? " with the video" : ""} to the students.`,
      });
    } catch (err) {
      setSendMessage({ ok: false, text: errorText(err, "Sending") });
    } finally {
      setSending(false);
    }
  };

  const scoreTake = async () => {
    const t = target.trim();
    if (!take || !t) return;
    setBusy("score");
    setError(null);
    setResult(null);
    try {
      setResult(await submitIpaAttempt(take.wav, t, undefined, chosenTarget));
      setScoredWith({ wav: take.wav, target: t, targetSound: chosenTarget || null, at: Date.now() });
    } catch (err) {
      setError(errorText(err, "Scoring IPA"));
    } finally {
      setBusy(null);
    }
  };

  const inputCls = "border border-gray-300 rounded px-2 py-1 bg-white";
  const btnCls = "px-3 py-1.5 rounded text-white font-medium disabled:opacity-50";
  const shownError = error ?? recorderError;
  const customAliasEntries = config ? Object.entries(config.aliases) : [];

  return (
    <div className="flex flex-col gap-3 p-3 mt-[30px] bg-white rounded-b-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-lg font-bold text-gray-800">IPA Training</h2>
        <div className="flex items-center gap-2 text-xs">
          {config ? (
            <span className="text-violet-700">
              {customAliasEntries.length} custom aliases · {config.available_clips.length} clip(s) in assets/ipa/
            </span>
          ) : configError ? (
            <span className="text-red-700">{configError}</span>
          ) : (
            <span className="text-gray-500">Loading IPA config…</span>
          )}
          <button onClick={reloadConfig} className="underline text-gray-600 hover:text-gray-900">
            Reload aliases/clips
          </button>
        </div>
      </div>

      {/* Quick test presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm text-gray-600">Try:</span>
        {QUICK_PRESETS.map((p) => (
          <button
            key={p}
            onClick={() => {
              setTarget(p);
              setPreview(null);
              setResult(null);
              setError(null);
              reset();
            }}
            className="px-2 py-0.5 rounded-full border border-violet-300 bg-violet-50 text-sm text-violet-900 hover:bg-violet-100"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Live custom aliases from assets/ipa/aliases.json */}
      {customAliasEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-xs font-medium text-gray-600 mr-1">Your twists:</span>
          {customAliasEntries.map(([alias, ipa]) => (
            <button
              key={alias}
              type="button"
              onClick={() => insertSymbol(alias)}
              title={`Insert "${alias}" (maps to /${ipa}/)`}
              className="px-2 py-0.5 rounded border border-teal-300 bg-teal-50 text-xs text-teal-900 hover:bg-teal-100"
            >
              <strong>{alias}</strong> <span className="text-gray-500">→ {ipa}</span>
            </button>
          ))}
        </div>
      )}

      {/* Standard IPA symbol picker */}
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs font-medium text-gray-600 mr-1">IPA symbols:</span>
        {STANDARD_IPA_SYMBOLS.map((sym) => (
          <button
            key={sym}
            type="button"
            onClick={() => insertSymbol(sym)}
            className="px-2 py-0.5 rounded border border-gray-300 bg-gray-50 text-sm font-mono text-gray-800 hover:bg-gray-200"
          >
            {sym}
          </button>
        ))}
      </div>

      {/* Input + Play + Preview + Send */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          value={target}
          onChange={(e) => {
            setTarget(e.target.value);
            setPreview(null);
          }}
          placeholder="e.g. neɪshần  or  shɪp, sheep  or  ee"
          aria-label="IPA target sound or word sequence"
          className={`${inputCls} w-72 font-mono`}
        />
        <button
          onClick={() => void playTarget()}
          disabled={!target.trim() || playState !== "idle"}
          className={`${btnCls} bg-teal-600 hover:bg-teal-700`}
        >
          {playState === "loading" ? "Loading…" : playState === "playing" ? "Playing…" : "▶ Play"}
        </button>
        <button
          onClick={() => void previewTarget()}
          disabled={!target.trim() || busy !== null}
          className={`${btnCls} bg-indigo-600 hover:bg-indigo-700`}
        >
          {busy === "preview" ? "Checking…" : "Preview IPA"}
        </button>
        <button
          onClick={() => void sendToStudents()}
          disabled={!target.trim() || sending}
          className={`${btnCls} bg-orange-600 hover:bg-orange-700`}
        >
          {sending ? "Sending…" : "Send To Students"}
        </button>
        {sendMessage && (
          <span className={`text-sm ${sendMessage.ok ? "text-green-700" : "text-red-700"}`}>
            {sendMessage.text}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <label className="flex items-center gap-2 text-sm text-gray-800">
          <input type="checkbox" checked={showIpa} onChange={(e) => setShowIpa(e.target.checked)} />
          Show IPA text to students
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-800">
          <input type="checkbox" checked={includeVideo} onChange={(e) => setIncludeVideo(e.target.checked)} />
          Include video
        </label>
        {includeVideo && (
          <>
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => {
                videoManuallyEdited.current = true;
                setVideoUrl(e.target.value);
              }}
              placeholder="https://youtu.be/…"
              aria-label="Video URL"
              className={`${inputCls} w-80 text-sm`}
            />
            {defaultVideoUrl && videoUrl.trim() === defaultVideoUrl && (
              <span className="text-xs text-teal-700">Default for this sound (assets/ipa/videos.json)</span>
            )}
          </>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label className="flex flex-wrap items-center gap-2 text-sm text-gray-800">
          <b className="text-red-700">Target sound</b>
          <input
            value={targetSound}
            onChange={(e) => { setTargetSound(e.target.value); setResult(null); }}
            list="ipa-target-sounds"
            placeholder="e.g. z (empty = judge every sound)"
            aria-label="Target sound"
            className={`${inputCls} w-64 font-mono`}
          />
          <datalist id="ipa-target-sounds">
            {soundChoices.map((c) => (
              <option key={c.ipa} value={c.ipa}>
                {c.hint ? `${c.hint} ` : ""}(in {c.items.join(", ")})
              </option>
            ))}
          </datalist>
          {targetSound && (
            <button
              type="button"
              onClick={() => { setTargetSound(""); setResult(null); }}
              className="text-xs text-gray-600 underline"
            >
              Clear
            </button>
          )}
        </label>
        {chosenTarget && soundsKnown && !chosenChoice && (
          <p className="m-0 text-sm text-amber-700">
            None of the items has /{chosenTarget}/, so scoring and sending will be refused. The items' sounds:{" "}
            <span className="font-mono">{soundChoices.map((c) => `/${c.ipa}/`).join(" ")}</span>
          </p>
        )}
        <p className="m-0 text-sm text-gray-600 leading-relaxed">
          {chosenTarget ? (
            <>
              Only /{chosenTarget}/{chosenChoice?.hint ? ` (${chosenChoice.hint})` : ""} is judged: each item's score is
              that sound's score, and the rest of the item isn't judged. Items without /{chosenTarget}/ are practice:
              scored, but left out of the overall score.
            </>
          ) : (
            <>
              Type a sound (a vowel or a consonant, as IPA, e.g. <code className="font-semibold text-gray-800">z</code>,{" "}
              <code className="font-semibold text-gray-800">iː</code>, <code className="font-semibold text-gray-800">tʃ</code>)
              to judge only that sound; the box suggests the sounds of your items. Empty: every sound of each item is judged.
            </>
          )}
        </p>
      </div>

      <p className="m-0 text-sm text-gray-600 leading-relaxed">
        Tip: Separate multiple sounds/words with commas (e.g. <code className="font-semibold text-gray-800">shɪp, sheep</code>).
        Use Vietnamese huyền (<code className="font-semibold text-gray-800">ầ, ờ, ờr</code>) for light unstressed syllables
        (e.g. <code className="font-semibold text-gray-800">neɪshần</code>, <code className="font-semibold text-gray-800">ờbaot</code>)
        or <code className="font-semibold text-gray-800">ˈ</code> before a stressed vowel. Add new shorthands anytime in{" "}
        <code className="font-semibold text-gray-800">assets/ipa/aliases.json</code> and click <em>Reload aliases/clips</em>.
      </p>

      {/* Preview breakdown */}
      {preview && (
        <div className="rounded border border-indigo-200 bg-indigo-50 p-2.5 text-sm text-gray-800">
          {preview.items.map((it, idx) => (
            <div key={idx} className="mb-1 last:mb-0">
              <strong>{it.display_text}</strong> → <span className="font-mono text-indigo-900">/{it.phonemes.join(" ")}/</span>
              {it.syllable_count >= 2 && it.stressed_syllable_index != null && (
                <span className="ml-2 text-xs text-indigo-700">
                  (stress: syllable {it.stressed_syllable_index + 1} of {it.syllable_count})
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Test it myself: the teacher records the target and scores it. */}
      <fieldset className="flex flex-col gap-2 rounded-md border border-gray-400 p-3">
      <legend className="px-1 text-lg font-semibold text-gray-800">Test it myself</legend>
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => { setResult(null); void record(); }}
          disabled={recording || converting || busy === "score"}
          className={`${btnCls} bg-red-600 hover:bg-red-700`}
        >
          {take ? "Record again" : "● Record"}
        </button>
        <button
          onClick={stop}
          disabled={!recording}
          className="px-3 py-1.5 rounded bg-gray-300 hover:bg-gray-400 text-gray-800 disabled:opacity-50"
        >
          Stop
        </button>
        {recording && <span className="text-sm text-red-600 animate-pulse">Recording… say it, then Stop.</span>}
        {converting && <span className="text-sm text-gray-600">Preparing…</span>}
        {take && !recording && (
          <>
            <audio key={take.url} src={take.url} controls className="h-8" />
            <button
              onClick={() => void scoreTake()}
              disabled={busy !== null || !target.trim()}
              className={`${btnCls} bg-violet-600 hover:bg-violet-700`}
            >
              {busy === "score" ? "Scoring…" : "Score it"}
            </button>
          </>
        )}
      </div>

      {shownError && <p className="m-0 text-sm text-red-700">⚠️ {shownError}</p>}

      {result && (
        <div className="flex flex-col gap-2 rounded border border-violet-200 bg-violet-50 p-3 text-sm">
          <div>
            <span className={`text-xl font-bold ${scoreClass(result.overall_score)}`}>
              {Math.round(result.overall_score)}
            </span>
            <span className="text-gray-700"> / 100 · {result.grade}</span>
            <span className="text-gray-500"> · {(result.audio_duration_ms / 1000).toFixed(1)} s</span>
          </div>
          {result.feedback.length > 0 && (
            <ul className="m-0 pl-5 list-disc text-gray-800">
              {result.feedback.map((f, i) => <li key={i}>{f}</li>)}
            </ul>
          )}
          {result.occurrences.length > 0 && (
            <table className="border-collapse bg-white">
              <thead>
                <tr>
                  <th className={cell}>Target</th>
                  <th className={cell}>Canonical</th>
                  <th className={cell}>Score</th>
                  <th className={cell}>Heard</th>
                  <th className={cell}>Stress / Notes</th>
                </tr>
              </thead>
              <tbody>
                {result.occurrences.map((o) => (
                  <tr key={o.index}>
                    <td className={cell}><strong>{o.target}</strong></td>
                    <td className={`${cell} font-mono text-gray-600`}>/{o.phonemes.join(" ")}/</td>
                    <td className={`${cell} ${o.missing ? "text-gray-400" : scoreClass(o.score)}`}>
                      {o.missing ? "missing" : `${Math.round(o.score)} (${o.grade})`}
                      {o.counts === false && <span className="text-gray-500"> · practice</span>}
                    </td>
                    <td className={`${cell} font-mono`}>/{o.heard_phonemes.join(" ")}/</td>
                    <td className={cell}>
                      {o.stress_diagnostics && (
                        <span className={o.stress_diagnostics.stress_correct ? "text-green-700 mr-2" : "text-red-700 mr-2"}>
                          stress {o.stress_diagnostics.stress_correct ? "ok" : "off"} ({Math.round(o.stress_diagnostics.stress_score)})
                        </span>
                      )}
                      {o.feedback.join(" ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <details>
            <summary className="cursor-pointer text-xs text-gray-500">Raw reply</summary>
            <pre className="m-0 mt-1 max-h-64 overflow-auto bg-white p-2 text-xs">
              {JSON.stringify(result, null, 2)}
            </pre>
          </details>
          {scoredWith && (
            <IpaSaveTest
              key={scoredWith.at}
              wav={scoredWith.wav}
              target={scoredWith.target}
              targetSound={scoredWith.targetSound}
              result={result}
            />
          )}
        </div>
      )}
      </fieldset>

      <IpaResults ipaId={sentId} />
    </div>
  );
}
