import { sendButtonClass } from "../shared/sendButton";
import { useEffect, useRef, useState } from "react";
import { toWav16kMono } from "../shared/wav";
import { useRecorder } from "../shadowing/useRecorder";
import AzureResults from "./AzureResults";
import AzureWaveform, { type WaveformSlice } from "./AzureWaveform";
import { formatPhoneme, heardLabel } from "./phonemeAliases";
import {
  assessAzurePronunciation,
  sendAzureToStudents,
  fetchAzurePronunciationStatus,
  type AzurePhonemeResult,
  type AzurePronunciationResult,
  type AzurePronunciationStatus,
  type AzureWordResult,
} from "./azurePronClient";

const QUICK_PRESETS = [
  "sheep, ship",
  "three, tree",
  "nation",
  "comfortable",
  "She sells seashells by the seashore.",
  "The weather is very nice today, so I think I'll go for a walk.",
  "I asked my friend if she could help me finish the project.",
];

const LANGUAGES = [
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "en-AU", label: "English (AU)" },
];

const errorText = (err: unknown, what: string) => {
  const data = (err as { response?: { data?: unknown } }).response?.data;
  const detail =
    data && typeof data === "object" && "error" in data ? String((data as { error: unknown }).error)
    : data && typeof data === "object" && "detail" in data ? String((data as { detail: unknown }).detail)
    : err instanceof Error ? err.message : String(err);
  return `${what} failed: ${detail}`;
};

const scoreTextClass = (n: number | null | undefined) => {
  if (n == null) return "text-gray-400";
  if (n >= 80) return "text-green-700";
  if (n >= 60) return "text-amber-700";
  return "text-red-700";
};

const scoreBarClass = (n: number | null | undefined) => {
  if (n == null) return "bg-gray-300";
  if (n >= 80) return "bg-green-600";
  if (n >= 60) return "bg-amber-500";
  return "bg-red-600";
};

const phonemeChipClass = (n: number | null | undefined) => {
  if (n == null) return "border-gray-300 bg-gray-50 text-gray-700";
  if (n >= 80) return "border-green-300 bg-green-50 text-green-900";
  if (n >= 60) return "border-amber-300 bg-amber-50 text-amber-900";
  return "border-red-300 bg-red-50 text-red-900";
};

const wordPillClass = (w: AzureWordResult) => {
  if (w.error_type === "Omission") return "border-gray-300 bg-gray-100 text-gray-500 line-through";
  if (w.error_type === "Insertion") return "border-purple-300 bg-purple-50 text-purple-800 italic";
  if (w.error_type === "Mispronunciation") return "border-red-300 bg-red-50 text-red-900";
  return phonemeChipClass(w.accuracy_score);
};

const formatNBestTitle = (ph: AzurePhonemeResult, alphabet: "IPA" | "SAPI") => {
  const label = formatPhoneme(ph.phoneme, alphabet);
  const rawSuffix = label !== ph.phoneme ? ` (IPA /${ph.phoneme}/)` : "";
  if (!ph.nbest.length) return `${label}${rawSuffix}`;
  const alts = ph.nbest
    .map((a) => `${formatPhoneme(a.phoneme, alphabet)} ${a.score != null ? Math.round(a.score) : "?"}`)
    .join(", ");
  return `Expected ${label}${rawSuffix} (${ph.accuracy_score != null ? Math.round(ph.accuracy_score) : "?"}) — Heard: ${alts}`;
};

const cellCls = "border border-gray-200 px-2 py-1.5 text-left align-top";

function ScoreCard({ label, score, subtitle }: { label: string; score: number | null | undefined; subtitle?: string }) {
  const rounded = score != null ? Math.round(score) : null;
  return (
    <div className="flex flex-col gap-1 rounded border border-gray-200 bg-white px-3 py-2 min-w-[115px]">
      <span className="text-xs font-medium text-gray-500">{label}</span>
      <div className="flex items-baseline gap-1">
        <span className={`text-2xl font-bold ${scoreTextClass(score)}`}>
          {rounded != null ? rounded : "—"}
        </span>
        {rounded != null && <span className="text-xs text-gray-400">/ 100</span>}
      </div>
      <div className="h-1.5 w-full rounded bg-gray-100 overflow-hidden">
        <div
          className={`h-full ${scoreBarClass(score)}`}
          style={{ width: `${Math.max(0, Math.min(100, rounded ?? 0))}%` }}
        />
      </div>
      {subtitle && <span className="text-[11px] text-gray-500">{subtitle}</span>}
    </div>
  );
}

export default function AzurePronunciationPanel() {
  const [status, setStatus] = useState<AzurePronunciationStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [referenceText, setReferenceText] = useState(
    "The weather is very nice today, so I think I'll go for a walk.",
  );
  const [language, setLanguage] = useState("en-US");
  const [phonemeAlphabet, setPhonemeAlphabet] = useState<"IPA" | "SAPI">("IPA");
  const [granularity, setGranularity] = useState<"Phoneme" | "Word" | "FullText">("Phoneme");
  const [enableProsody, setEnableProsody] = useState(true);
  const [enableMiscue, setEnableMiscue] = useState(true);
  const [normalizeAudio, setNormalizeAudio] = useState(true);
  // Send to Students: the reference text and the settings above go to the students (Django's
  // azure_pronunciation_send); their takes are scored with them and listed in Student results.
  const [sending, setSending] = useState(false);
  const [sendMessage, setSendMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [sentId, setSentId] = useState<string | undefined>(undefined);

  const { recording, converting, take, error: recorderError, record, stop, reset } =
    useRecorder({ normalize: normalizeAudio });

  // Optional uploaded audio clip (converted to 16 kHz mono WAV in the browser).
  const [uploadedClip, setUploadedClip] = useState<{ wav: Blob; url: string; name: string } | null>(null);
  const [convertingUpload, setConvertingUpload] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [assessing, setAssessing] = useState(false);
  const [result, setResult] = useState<AzurePronunciationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playSlice, setPlaySlice] = useState<WaveformSlice | null>(null);

  const triggerSlice = (offsetMs: number | null, durationMs: number | null) => {
    if (offsetMs == null || durationMs == null || durationMs <= 0) return;
    setPlaySlice({ startMs: offsetMs, endMs: offsetMs + durationMs, key: Date.now() });
  };

  // Check backend Azure Speech credentials once on mount.
  useEffect(() => {
    let live = true;
    fetchAzurePronunciationStatus()
      .then((s) => {
        if (live) setStatus(s);
      })
      .catch((err) => {
        if (live) setStatusError(errorText(err, "Checking Azure Speech status"));
      });
    return () => {
      live = false;
    };
  }, []);

  // Revoke uploaded clip blob URL when replaced or unmounted.
  useEffect(() => {
    return () => {
      if (uploadedClip) URL.revokeObjectURL(uploadedClip.url);
    };
  }, [uploadedClip]);

  const activeClip = uploadedClip
    ? { wav: uploadedClip.wav, url: uploadedClip.url, label: uploadedClip.name }
    : take
      ? { wav: take.wav, url: take.url, label: "Microphone recording" }
      : null;

  const handleStartRecord = () => {
    setError(null);
    setResult(null);
    setUploadedClip(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    void record();
  };

  const handleUploadFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setResult(null);
    reset();
    setConvertingUpload(true);
    try {
      const wav = await toWav16kMono(file, { normalize: normalizeAudio });
      setUploadedClip({ wav, url: URL.createObjectURL(wav), name: file.name });
    } catch (err) {
      setError(errorText(err, "Decoding audio file"));
    } finally {
      setConvertingUpload(false);
    }
  };

  const handleAssess = async () => {
    if (!activeClip) return;
    setError(null);
    setAssessing(true);
    try {
      const res = await assessAzurePronunciation({
        audio: activeClip.wav,
        referenceText: referenceText.trim(),
        language,
        granularity,
        phonemeAlphabet,
        enableMiscue: Boolean(referenceText.trim()) && enableMiscue,
        enableProsody,
        nbestPhonemeCount: 5,
      });
      setResult(res);
    } catch (err) {
      setError(errorText(err, "Azure pronunciation assessment"));
    } finally {
      setAssessing(false);
    }
  };

  const handleSend = async () => {
    if (!referenceText.trim() || sending) return;
    setSending(true);
    setSendMessage(null);
    try {
      const sent = await sendAzureToStudents({
        reference_text: referenceText.trim(),
        language,
        granularity,
        phoneme_alphabet: phonemeAlphabet,
        enable_miscue: enableMiscue,
        enable_prosody: enableProsody,
        nbest_phoneme_count: 5,
      });
      setSentId(sent.azure_id);
      setSendMessage({ ok: true, text: `Sent “${sent.reference_text}” to the students.` });
    } catch (err) {
      setSendMessage({ ok: false, text: errorText(err, "Sending") });
    } finally {
      setSending(false);
    }
  };

  const inputCls = "border border-gray-300 rounded px-2 py-1 bg-white";
  const btnCls = "px-3 py-1.5 rounded text-white font-medium disabled:opacity-50";
  const shownError = error ?? recorderError;

  return (
    <div className="flex flex-col gap-3 p-3 mt-[30px] bg-white rounded-b-md">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-lg font-bold text-gray-800">Azure Pronunciation Check</h2>
        <div className="text-xs">
          {status ? (
            status.configured ? (
              <span className="rounded-full border border-teal-300 bg-teal-50 px-2.5 py-0.5 text-teal-800 font-medium">
                Azure Speech ready · {status.region}
              </span>
            ) : (
              <span className="rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-red-800 font-medium">
                AZURE_SPEECH_KEY / AZURE_SERVICE_REGION not configured
              </span>
            )
          ) : statusError ? (
            <span className="text-red-700">{statusError}</span>
          ) : (
            <span className="text-gray-500">Checking Azure Speech config…</span>
          )}
        </div>
      </div>

      {/* Quick test presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm text-gray-600">Try:</span>
        {QUICK_PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => {
              setReferenceText(p);
              setResult(null);
              setError(null);
            }}
            className="px-2 py-0.5 rounded-full border border-sky-300 bg-sky-50 text-sm text-sky-900 hover:bg-sky-100"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Reference text */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <label htmlFor="azure-pron-ref" className="text-sm font-medium text-gray-800">
            Reference text <span className="font-normal text-gray-500">(leave blank for unscripted assessment)</span>
          </label>
          {referenceText && (
            <button
              type="button"
              onClick={() => {
                setReferenceText("");
                setResult(null);
              }}
              className="text-xs text-gray-500 underline hover:text-gray-800"
            >
              Clear
            </button>
          )}
        </div>
        <textarea
          id="azure-pron-ref"
          rows={2}
          value={referenceText}
          onChange={(e) => setReferenceText(e.target.value)}
          placeholder="Type an English word, phrase, or sentence to read aloud…"
          className={`${inputCls} w-full text-sm`}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={!referenceText.trim() || sending}
            title={!referenceText.trim() ? "Type the text the students should read first" : undefined}
            className={sendButtonClass(!!referenceText.trim())}
          >
            {sending ? "Sending…" : "Send To Students"}
          </button>
          <span className="text-xs text-gray-500">
            The students read this text aloud; their takes are scored with the settings below (as set when you send).
          </span>
          {sendMessage && (
            <span className={`text-sm ${sendMessage.ok ? "text-green-700" : "text-red-700"}`}>
              {sendMessage.ok ? "✓ " : "⚠️ "}{sendMessage.text}
            </span>
          )}
        </div>
      </div>

      {/* Options */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray-800">
        <label className="flex items-center gap-1.5">
          <span className="text-gray-600">Accent:</span>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className={`${inputCls} text-sm`}
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-1.5">
          <span className="text-gray-600">Phonemes:</span>
          <select
            value={phonemeAlphabet}
            onChange={(e) => setPhonemeAlphabet(e.target.value as "IPA" | "SAPI")}
            className={`${inputCls} text-sm`}
          >
            <option value="IPA">IPA</option>
            <option value="SAPI">SAPI</option>
          </select>
        </label>

        <label className="flex items-center gap-1.5">
          <span className="text-gray-600">Granularity:</span>
          <select
            value={granularity}
            onChange={(e) => setGranularity(e.target.value as "Phoneme" | "Word" | "FullText")}
            className={`${inputCls} text-sm`}
          >
            <option value="Phoneme">Phoneme</option>
            <option value="Word">Word</option>
            <option value="FullText">FullText</option>
          </select>
        </label>

        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={enableProsody}
            onChange={(e) => setEnableProsody(e.target.checked)}
          />
          Prosody (stress/intonation)
        </label>

        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={enableMiscue}
            disabled={!referenceText.trim()}
            onChange={(e) => setEnableMiscue(e.target.checked)}
          />
          <span className={!referenceText.trim() ? "text-gray-400" : ""}>Miscue (omissions/insertions)</span>
        </label>

        <label
          className="flex items-center gap-1.5"
          title="Peak-normalize the recording to full volume before sending to Azure"
        >
          <input
            type="checkbox"
            checked={normalizeAudio}
            onChange={(e) => setNormalizeAudio(e.target.checked)}
          />
          Normalize volume
        </label>
      </div>

      {/* Record / Upload / Assess */}
      <fieldset className="flex flex-col gap-2.5 rounded-md border border-gray-400 p-3">
        <legend className="px-1 text-base font-semibold text-gray-800">Record or upload audio</legend>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleStartRecord}
            disabled={recording || converting || convertingUpload || assessing}
            className={`${btnCls} bg-red-600 hover:bg-red-700`}
          >
            {take ? "Record again" : "● Record"}
          </button>

          <button
            type="button"
            onClick={stop}
            disabled={!recording}
            className="px-3 py-1.5 rounded bg-gray-300 hover:bg-gray-400 text-gray-800 disabled:opacity-50"
          >
            Stop
          </button>

          <label className="px-3 py-1.5 rounded border border-gray-300 bg-gray-50 hover:bg-gray-100 text-sm text-gray-700 cursor-pointer">
            Upload audio…
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              disabled={recording || converting || convertingUpload || assessing}
              onChange={(e) => void handleUploadFile(e.target.files?.[0])}
            />
          </label>

          {recording && (
            <span className="text-sm text-red-600 animate-pulse">Recording… speak, then click Stop.</span>
          )}
          {(converting || convertingUpload) && (
            <span className="text-sm text-gray-600">Preparing 16 kHz WAV…</span>
          )}

          {activeClip && !recording && !converting && !convertingUpload && (
            <button
              type="button"
              onClick={() => void handleAssess()}
              disabled={assessing}
              className={`${btnCls} bg-sky-600 hover:bg-sky-700`}
            >
              {assessing ? "Assessing with Azure…" : "Check with Azure"}
            </button>
          )}
        </div>

        {uploadedClip && !recording && (
          <div className="text-xs text-gray-500">Loaded file: {uploadedClip.name}</div>
        )}

        {activeClip && !recording && !converting && !convertingUpload && (
          <AzureWaveform
            key={activeClip.url}
            audioUrl={activeClip.url}
            words={result?.words}
            phonemeAlphabet={result?.phoneme_alphabet}
            playSlice={playSlice}
          />
        )}

        {shownError && <p className="m-0 text-sm text-red-700">⚠️ {shownError}</p>}

        {/* Results */}
        {result && (
          <div className="flex flex-col gap-3 rounded border border-sky-200 bg-sky-50/70 p-3 text-sm">
            {result.no_speech ? (
              <p className="m-0 text-amber-800">
                No speech was detected in the recording. Try speaking louder or closer to the microphone.
              </p>
            ) : (
              <>
                {/* Score summary cards */}
                <div className="flex flex-wrap gap-2">
                  <ScoreCard
                    label="Pronunciation"
                    score={result.scores?.pronunciation}
                    subtitle="Overall"
                  />
                  <ScoreCard label="Accuracy" score={result.scores?.accuracy} subtitle="Phoneme match" />
                  <ScoreCard label="Fluency" score={result.scores?.fluency} subtitle="Pace & pauses" />
                  {result.enable_prosody && (
                    <ScoreCard label="Prosody" score={result.scores?.prosody} subtitle="Stress & rhythm" />
                  )}
                  {result.reference_text && (
                    <ScoreCard
                      label="Completeness"
                      score={result.scores?.completeness}
                      subtitle="Words spoken"
                    />
                  )}
                </div>

                {/* Transcript & metadata */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-sky-200 bg-white px-3 py-2">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 mr-2">
                      Heard:
                    </span>
                    {/* Azure's own transcript copies the reference text, so the heard words are
                        rebuilt from each sound's top N-best guess (heardLabel). */}
                    <span className="text-gray-900 font-medium">
                      {result.words.length > 0
                        ? result.words
                            .filter((w) => w.error_type !== "Omission")
                            .map((w, i) => {
                              const h = heardLabel(w, result.phoneme_alphabet);
                              return (
                                <span key={i} className={h.differs ? "text-red-700 font-semibold" : ""}>
                                  {i > 0 ? " " : ""}{h.text}
                                </span>
                              );
                            })
                        : result.recognized_text || "(empty)"}
                    </span>
                  </div>
                  <div className="text-xs text-gray-500">
                    {result.language} · {result.phoneme_alphabet}
                    {result.duration_ms != null ? ` · ${(result.duration_ms / 1000).toFixed(1)} s` : ""}
                  </div>
                </div>

                {/* Color-coded word strip */}
                {result.words.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {result.words.map((w, idx) => {
                      const canPlay = w.offset_ms != null && w.duration_ms != null && w.duration_ms > 0;
                      const heard = heardLabel(w, result.phoneme_alphabet);
                      return (
                        <button
                          key={`${w.word}-${idx}`}
                          type="button"
                          disabled={!canPlay}
                          onClick={() => triggerSlice(w.offset_ms, w.duration_ms)}
                          title={
                            (heard.differs ? `heard “${heard.text}” for “${w.word}” · ` : "") +
                            (w.error_type !== "None"
                              ? `${w.word}: ${w.error_type}`
                              : `${w.word}: ${w.accuracy_score != null ? Math.round(w.accuracy_score) : "—"}/100`) +
                            (canPlay ? " (click to play)" : "")
                          }
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-sm font-medium ${
                            canPlay ? "cursor-pointer hover:brightness-95" : "cursor-default"
                          } ${wordPillClass(w)}`}
                        >
                          {heard.differs ? (
                            <span>
                              {heard.text} <span className="text-xs font-normal opacity-70">for {w.word}</span>
                            </span>
                          ) : (
                            <span>{w.word}</span>
                          )}
                          {w.accuracy_score != null && w.error_type !== "Omission" && w.error_type !== "Insertion" && (
                            <span className="text-xs opacity-75">{Math.round(w.accuracy_score)}</span>
                          )}
                          {w.error_type !== "None" && (
                            <span className="text-[10px] uppercase tracking-wide font-semibold">
                              {w.error_type}
                            </span>
                          )}
                          {w.prosody_errors.map((pe) => (
                            <span
                              key={pe}
                              className="rounded bg-amber-200 px-1 text-[10px] font-semibold text-amber-950"
                            >
                              {pe}
                            </span>
                          ))}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Detailed word -> syllable -> phoneme breakdown */}
                {result.words.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse bg-white text-sm">
                      <thead>
                        <tr className="bg-gray-50 text-xs text-gray-600">
                          <th className={cellCls}>Word</th>
                          <th className={cellCls}>Heard</th>
                          <th className={cellCls}>Score</th>
                          <th className={cellCls}>Status / Prosody</th>
                          {result.words.some((w) => w.syllables.length > 0) && (
                            <th className={cellCls}>Syllables</th>
                          )}
                          {result.words.some((w) => w.phonemes.length > 0) && (
                            <th className={cellCls}>Phonemes ({result.phoneme_alphabet}) &amp; N-best heard</th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {result.words.map((w, idx) => {
                          const showSyllables = result.words.some((x) => x.syllables.length > 0);
                          const showPhonemes = result.words.some((x) => x.phonemes.length > 0);
                          const weakPhonemes = w.phonemes.filter(
                            (p) => p.accuracy_score != null && p.accuracy_score < 80 && p.nbest.length > 0,
                          );
                          return (
                            <tr key={`${w.word}-${idx}`}>
                              <td className={cellCls}>
                                <strong className={w.error_type === "Omission" ? "line-through text-gray-400" : ""}>
                                  {w.word}
                                </strong>
                              </td>
                              <td className={cellCls}>
                                {w.error_type === "Omission" ? (
                                  <span className="text-xs text-gray-400">—</span>
                                ) : (() => {
                                  const heard = heardLabel(w, result.phoneme_alphabet);
                                  return (
                                    <span className={heard.differs ? "font-semibold text-red-700" : "text-gray-700"}>
                                      {heard.text}
                                    </span>
                                  );
                                })()}
                              </td>
                              <td className={`${cellCls} font-semibold ${scoreTextClass(w.accuracy_score)}`}>
                                {w.accuracy_score != null ? Math.round(w.accuracy_score) : "—"}
                              </td>
                              <td className={cellCls}>
                                <div className="flex flex-wrap gap-1">
                                  {w.error_type !== "None" ? (
                                    <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-800">
                                      {w.error_type}
                                    </span>
                                  ) : (
                                    <span className="text-xs text-gray-400">OK</span>
                                  )}
                                  {w.prosody_errors.map((pe) => (
                                    <span
                                      key={pe}
                                      className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900"
                                    >
                                      {pe}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              {showSyllables && (
                                <td className={cellCls}>
                                  <div className="flex flex-wrap gap-1">
                                    {w.syllables.map((s, si) => (
                                      <span
                                        key={si}
                                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs font-mono ${phonemeChipClass(s.accuracy_score)}`}
                                        title={s.grapheme ? `${s.grapheme} /${s.syllable}/` : s.syllable}
                                      >
                                        <span>{s.grapheme || s.syllable}</span>
                                        {s.syllable && s.grapheme && (
                                          <span className="opacity-70">/{s.syllable}/</span>
                                        )}
                                        <span className="font-sans font-semibold">
                                          {s.accuracy_score != null ? Math.round(s.accuracy_score) : "—"}
                                        </span>
                                      </span>
                                    ))}
                                  </div>
                                </td>
                              )}
                              {showPhonemes && (
                                <td className={cellCls}>
                                  <div className="flex flex-wrap gap-1">
                                    {w.phonemes.map((p, pi) => {
                                      const canPlay =
                                        p.offset_ms != null && p.duration_ms != null && p.duration_ms > 0;
                                      return (
                                        <button
                                          key={pi}
                                          type="button"
                                          disabled={!canPlay}
                                          onClick={() => triggerSlice(p.offset_ms, p.duration_ms)}
                                          title={
                                            formatNBestTitle(p, result.phoneme_alphabet) +
                                            (canPlay ? " — click to play" : "")
                                          }
                                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs font-mono ${
                                            canPlay ? "cursor-pointer hover:brightness-95" : "cursor-help"
                                          } ${phonemeChipClass(p.accuracy_score)}`}
                                        >
                                          <span>{formatPhoneme(p.phoneme, result.phoneme_alphabet)}</span>
                                          <span className="font-sans font-semibold">
                                            {p.accuracy_score != null ? Math.round(p.accuracy_score) : "—"}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                  {weakPhonemes.length > 0 && (
                                    <div className="mt-1 flex flex-col gap-0.5 text-[11px] text-gray-600">
                                      {weakPhonemes.map((p, pi) => (
                                        <div key={pi}>
                                          <span className="font-mono font-semibold text-red-800">
                                            {formatPhoneme(p.phoneme, result.phoneme_alphabet)}
                                          </span>{" "}
                                          ({p.accuracy_score != null ? Math.round(p.accuracy_score) : "?"}) → heard:{" "}
                                          <span className="font-mono">
                                            {p.nbest
                                              .slice(0, 3)
                                              .map(
                                                (a) =>
                                                  `${formatPhoneme(a.phoneme, result.phoneme_alphabet)} ${a.score != null ? Math.round(a.score) : "?"}`,
                                              )
                                              .join(", ")}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}

            <details>
              <summary className="cursor-pointer text-xs text-gray-500">Raw Azure JSON</summary>
              <pre className="m-0 mt-1 max-h-72 overflow-auto bg-white p-2 text-xs">
                {JSON.stringify(result.raw, null, 2)}
              </pre>
            </details>
          </div>
        )}
      </fieldset>

      {/* The students' takes of the sent text (StudentAzure in their Playground). */}
      <AzureResults azureId={sentId} />
    </div>
  );
}
