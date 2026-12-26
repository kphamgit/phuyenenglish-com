import { sendButtonClass } from "../shared/sendButton";
import { useEffect, useRef, useState } from "react";
import IpaResults from "./IpaResults";
import IpaScoringNote from "./IpaScoringNote";
import IpaSyllablesNote from "./IpaSyllablesNote";
import {
  fetchIpaConfig,
  fetchIpaPreview,
  loadIpaItems,
  playIpaItems,
  sendIpaToStudents,
  type IpaConfigResponse,
  type IpaPreviewResponse,
} from "./ipaClient";

// Standard US English IPA symbols that aren't on a regular keyboard (the custom twists of
// PhonicsAnalyser's aliases.json, on since 2026-12-26, load dynamically and get their own row).
const STANDARD_IPA_SYMBOLS = [
  "iː", "ɪ", "ɛ", "æ", "ɑː", "ɔː", "ʊ", "uː", "ʌ", "ə", "ɚ", "ɜː",
  "eɪ", "aɪ", "oʊ", "aʊ", "ɔɪ",
  "θ", "ð", "ʃ", "ʒ", "tʃ", "dʒ", "ŋ", "ɡ", "ɹ",
  "ˈ", "ː", ".",
];

const QUICK_PRESETS = [
  "iː",
  "ʃɪp, ʃiːp",
  "iː, iː, iːz",
  "nˈeɪ-ʃən",
  "ə-bˈaʊt",
  "tˈiː-tʃɚ",
  "wˈɑːtʃɪz",
  "pliːz, pliːz, ˈpliːz-ɪŋ",
];

const errorText = (err: unknown, what: string) => {
  const data = (err as { response?: { data?: unknown } }).response?.data;
  const detail =
    data && typeof data === "object" && "error" in data ? String((data as { error: unknown }).error)
    : data && typeof data === "object" && "detail" in data ? String((data as { detail: unknown }).detail)
    : err instanceof Error ? err.message : String(err);
  return `${what} failed: ${detail}`;
};


interface TargetSoundChoice {
  ipa: string;
  hint: string | null;
  items: string[]; // the items with the sound
}

// Each sound of the previewed items once, in order of appearance, with the items that have it.
// When multi-phoneme words are present (e.g. "sh, sh, nei-shần"), suggest only sounds from the
// words because single lead-in symbols are practice-only when a target sound is selected.
function targetSoundChoices(items: IpaPreviewResponse["items"]): TargetSoundChoice[] {
  const hasWords = items.some((it) => it.phonemes.length > 1);
  const sourceItems = hasWords ? items.filter((it) => it.phonemes.length > 1) : items;
  const byIpa = new Map<string, TargetSoundChoice>();
  for (const it of sourceItems) {
    for (const ph of it.phonemes) {
      const choice = byIpa.get(ph) ?? { ipa: ph, hint: it.hints.find((h) => h.ipa === ph)?.hint ?? null, items: [] };
      if (!choice.items.includes(it.display_text)) choice.items.push(it.display_text);
      byIpa.set(ph, choice);
    }
  }
  return [...byIpa.values()];
}

export default function IpaPanel() {
  const [target, setTarget] = useState("nˈeɪ-ʃən");
  const [config, setConfig] = useState<IpaConfigResponse | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [preview, setPreview] = useState<IpaPreviewResponse | null>(null);
  const [showIpa, setShowIpa] = useState(true);
  // Send To Students' "Normalize volume": the students' takes are raised to full volume before
  // they're scored.
  const [sendNormalize, setSendNormalize] = useState(false);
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
  const [busy, setBusy] = useState<"preview" | null>(null);
  const [error, setError] = useState<string | null>(null);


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
      const sent = await sendIpaToStudents(t, showIpa, includeVideo ? videoUrl : "", chosenTarget, sendNormalize);
      setSentId(sent.ipa_id);
      setSendMessage({
        ok: true,
        text: `Sent /${sent.items.join(", ")}/${sent.target_sound ? `, target phoneme /${sent.target_sound}/,` : ""}${sent.video_id ? " with the video" : ""} to the students.`,
      });
    } catch (err) {
      setSendMessage({ ok: false, text: errorText(err, "Sending") });
    } finally {
      setSending(false);
    }
  };

  const inputCls = "border border-gray-300 rounded px-2 py-1 bg-white";
  const btnCls = "px-3 py-1.5 rounded text-white font-medium disabled:opacity-50";
  const customAliasEntries = config ? Object.entries(config.aliases) : [];

  return (
    <div className="flex flex-col gap-3 p-3 mt-[30px] bg-white rounded-b-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-lg font-bold text-gray-800">IPA Training</h2>
        <div className="flex items-center gap-2 text-xs">
          {config ? (
            <span className="text-violet-700">
              {customAliasEntries.length > 0 ? `${customAliasEntries.length} custom aliases · ` : ""}
              {config.available_clips.length} clip(s) in assets/ipa/
            </span>
          ) : configError ? (
            <span className="text-red-700">{configError}</span>
          ) : (
            <span className="text-gray-500">Loading IPA config…</span>
          )}
          <button onClick={reloadConfig} className="underline text-gray-600 hover:text-gray-900">
            {customAliasEntries.length > 0 ? "Reload aliases/clips" : "Reload clips"}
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
              setError(null);
            }}
            className="px-2 py-0.5 rounded-full border border-violet-300 bg-violet-50 text-sm text-violet-900 hover:bg-violet-100"
          >
            {p}
          </button>
        ))}
      </div>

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

      {/* The aliases (assets/ipa/aliases.json, from the server's config), beneath the symbols:
          shorthands that can be typed instead of a symbol. Click one to insert it. */}
      {config && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-xs font-medium text-gray-600 mr-1">Aliases:</span>
          {customAliasEntries.length > 0 ? (
            <>
              {customAliasEntries.map(([alias, ipa]) => (
                <button
                  key={alias}
                  type="button"
                  onClick={() => insertSymbol(alias)}
                  title={`Insert "${alias}" (read as /${ipa}/)`}
                  className="px-2 py-0.5 rounded border border-teal-300 bg-teal-50 text-sm text-teal-900 hover:bg-teal-100"
                >
                  <strong className="font-mono">{alias}</strong> <span className="text-gray-500">→</span> <span className="font-mono">{ipa}</span>
                </button>
              ))}
              <span className="text-xs text-gray-500 ml-1">
                Two letters of an alias that are really two sounds: put a hyphen between them (æt-hoʊm).
              </span>
            </>
          ) : (
            <span className="text-xs text-gray-500">
              none: the server has aliases turned off (restart VoiceAnalyzer after turning them on).
            </span>
          )}
        </div>
      )}

      {/* Input + Play + Preview + Send */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          value={target}
          onChange={(e) => {
            setTarget(e.target.value);
            setPreview(null);
          }}
          placeholder="e.g. nˈeɪ-ʃən  or  ʃɪp, ʃiːp  or  iː"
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
          className={sendButtonClass(!!target.trim())}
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
        <label
          className="flex items-center gap-2 text-sm text-gray-800"
          title="The students' recordings are raised to full volume before they are scored"
        >
          <input type="checkbox" checked={sendNormalize} onChange={(e) => setSendNormalize(e.target.checked)} />
          Normalize volume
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
          <b className="text-red-700">Target phoneme</b>
          <span className="text-xs text-gray-500">(optional)</span>
          <input
            value={targetSound}
            onChange={(e) => { setTargetSound(e.target.value); }}
            list="ipa-target-sounds"
            placeholder="e.g. z, ʃ, iː, ɪ, tʃ, θ, ð (optional)"
            aria-label="Target phoneme (optional)"
            className={`${inputCls} w-72 font-mono`}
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
              onClick={() => { setTargetSound(""); }}
              className="text-xs text-gray-600 underline"
            >
              Clear
            </button>
          )}
        </label>
        {chosenTarget && soundsKnown && !chosenChoice && (
          <p className="m-0 text-sm text-amber-700">
            None of the items has /{chosenTarget}/, so sending will be refused. The items' sounds:{" "}
            <span className="font-mono">{soundChoices.map((c) => `/${c.ipa}/`).join(" ")}</span>
          </p>
        )}
        <p className="m-0 text-sm text-gray-600 leading-relaxed">
          {chosenTarget ? (
            <>
              Only <b>multi-phoneme IPA items</b> (2+ phonemes, e.g. <span className="font-semibold text-red-700">"iːz"</span>,{" "}
              <span className="font-semibold text-red-700">"nˈeɪ-ʃən"</span>) containing <b>/{chosenTarget}/</b>
              {chosenChoice?.hint ? ` (${chosenChoice.hint})` : ""} are scored (by that sound alone; the rest of the
              item isn't judged).{" "}
              <b>
                Single IPA symbols (1 phoneme, e.g. <span className="text-red-700">"ʃ, ʃ"</span> in{" "}
                <span className="text-red-700">"ʃ, ʃ, nˈeɪ-ʃən"</span> or{" "}
                <span className="text-red-700">"iː, iː"</span> in{" "}
                <span className="text-red-700">"iː, iː, iːz"</span>) are practice only and won't get scored
              </b>
              , and multi-phoneme items without /{chosenTarget}/ are practice only too.
            </>
          ) : (
            <>
              <b>Optional:</b> leave empty to judge every sound in every item, or pick a canonical IPA vowel or
              consonant — e.g. vowels <code className="font-semibold text-gray-800">iː</code>,{" "}
              <code className="font-semibold text-gray-800">ɪ</code>,{" "}
              <code className="font-semibold text-gray-800">æ</code>,{" "}
              <code className="font-semibold text-gray-800">eɪ</code>,{" "}
              <code className="font-semibold text-gray-800">oʊ</code>,{" "}
              <code className="font-semibold text-gray-800">ɚ</code> or consonants{" "}
              <code className="font-semibold text-gray-800">z</code>,{" "}
              <code className="font-semibold text-gray-800">ʃ</code>,{" "}
              <code className="font-semibold text-gray-800">tʃ</code>,{" "}
              <code className="font-semibold text-gray-800">θ</code>,{" "}
              <code className="font-semibold text-gray-800">ð</code>,{" "}
              <code className="font-semibold text-gray-800">ŋ</code> (the box suggests the IPA symbols in your items).{" "}
              <b>
                When a target phoneme is selected, single IPA symbols (1 phoneme) appearing alongside multi-phoneme items
                (2+ phonemes — phonetic combinations like{" "}
                <span className="text-red-700">"iːz"</span>,{" "}
                <span className="text-red-700">"iːp"</span>, or{" "}
                <span className="text-red-700">"nˈeɪ-ʃən"</span>, which don't need to be real English words) are
                practice only and won't get scored (e.g.{" "}
                <span className="text-red-700">"ʃ, ʃ, nˈeɪ-ʃən"</span>,{" "}
                <span className="text-red-700">"iː, iː, iːp"</span>,{" "}
                <span className="text-red-700">"iː, iː, iːz"</span>) — only the multi-phoneme items containing the
                target phoneme are scored.
              </b>
            </>
          )}
        </p>
      </div>

      <p className="m-0 text-sm text-gray-600 leading-relaxed">
        Tip: Use standard US English IPA symbols (click buttons above to insert). Separate multiple items with commas
        (e.g. <code className="font-semibold text-gray-800">ʃɪp, ʃiːp</code> or{" "}
        <code className="font-semibold text-gray-800">iː, iː, iːz</code>), and use{" "}
        <code className="font-semibold text-gray-800">-</code> for visual syllable breaks (e.g.{" "}
        <code className="font-semibold text-gray-800">nˈeɪ-ʃən</code>). Stress marks{" "}
        <code className="font-semibold text-gray-800">ˈ</code> and{" "}
        <code className="font-semibold text-gray-800">ˌ</code> are accepted cleanly for pasted dictionary IPA and model
        audio playback, but <b>IPA Training scores phonemes only</b> (use <b>Shadowing</b> for word stress and melody).
      </p>

      <IpaSyllablesNote />
      <IpaScoringNote />

      {/* Preview breakdown */}
      {preview && (
        <div className="rounded border border-indigo-200 bg-indigo-50 p-2.5 text-sm text-gray-800">
          {preview.items.map((it, idx) => (
            <div key={idx} className="mb-1 last:mb-0">
              <strong>{it.display_text}</strong> → <span className="font-mono text-indigo-900">/{it.phonemes.join(" ")}/</span>
            </div>
          ))}
        </div>
      )}

      {error && <p className="m-0 text-sm text-red-700">⚠️ {error}</p>}

      <IpaResults ipaId={sentId} />
    </div>
  );
}
