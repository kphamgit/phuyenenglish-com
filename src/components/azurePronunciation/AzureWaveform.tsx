import { useEffect, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";
import RegionsPlugin from "wavesurfer.js/dist/plugins/regions.esm.js";
import TimelinePlugin from "wavesurfer.js/dist/plugins/timeline.esm.js";
import type { AzureWordResult } from "./azurePronClient";
import { formatPhoneme, heardLabel } from "./phonemeAliases";

type OverlayMode = "words" | "phonemes" | "off";

export interface WaveformSlice {
  startMs: number;
  endMs: number;
  key: number;
}

interface AzureWaveformProps {
  audioUrl: string;
  words?: AzureWordResult[];
  phonemeAlphabet?: "IPA" | "SAPI";
  playSlice?: WaveformSlice | null;
  // The line under the waveform about the word labels (default: Azure's heard words). Phonics
  // passes its own, as its labels are its sounds and words.
  wordsHint?: string;
  // Students: just Play and the overlay; no time, speed or zoom controls.
  simple?: boolean;
}

const SPEED_OPTIONS = [0.5, 0.75, 1] as const;

function regionColor(score: number | null | undefined, errorType?: string): string {
  if (errorType === "Insertion") return "rgba(147, 51, 234, 0.22)";
  if (errorType === "Mispronunciation") return "rgba(220, 38, 38, 0.24)";
  if (score == null) return "rgba(100, 116, 139, 0.16)";
  if (score >= 80) return "rgba(22, 163, 74, 0.18)";
  if (score >= 60) return "rgba(217, 119, 6, 0.22)";
  return "rgba(220, 38, 38, 0.24)";
}

function makeRegionLabel(text: string): HTMLElement {
  const el = document.createElement("span");
  el.textContent = text;
  el.style.display = "inline-block";
  el.style.padding = "1px 4px";
  el.style.margin = "2px";
  el.style.borderRadius = "3px";
  el.style.background = "rgba(255, 255, 255, 0.85)";
  el.style.color = "#1f2937";
  el.style.fontSize = "11px";
  el.style.fontWeight = "600";
  el.style.lineHeight = "1.2";
  el.style.whiteSpace = "nowrap";
  el.style.pointerEvents = "none";
  return el;
}

function makePhonemeRegionContent(label: string, score: number | null): HTMLElement {
  const box = document.createElement("div");
  box.style.display = "flex";
  box.style.flexDirection = "column";
  box.style.justifyContent = "space-between";
  box.style.alignItems = "center";
  box.style.height = "100%";
  box.style.width = "100%";
  box.style.padding = "2px 0";
  box.style.boxSizing = "border-box";
  box.style.pointerEvents = "none";

  const top = document.createElement("span");
  top.textContent = label;
  top.style.padding = "1px 4px";
  top.style.borderRadius = "3px";
  top.style.background = "rgba(255, 255, 255, 0.88)";
  top.style.color = "#1f2937";
  top.style.fontSize = "11px";
  top.style.fontWeight = "600";
  top.style.lineHeight = "1.2";
  top.style.whiteSpace = "nowrap";
  top.style.fontFamily = "ui-monospace, SFMono-Regular, Menlo, monospace";
  box.appendChild(top);

  if (score != null) {
    const bottom = document.createElement("span");
    bottom.textContent = String(Math.round(score));
    bottom.style.padding = "0px 4px";
    bottom.style.borderRadius = "3px";
    bottom.style.background = "rgba(255, 255, 255, 0.88)";
    bottom.style.color = score >= 80 ? "#15803d" : score >= 60 ? "#b45309" : "#b91c1c";
    bottom.style.fontSize = "10px";
    bottom.style.fontWeight = "700";
    bottom.style.lineHeight = "1.2";
    bottom.style.whiteSpace = "nowrap";
    box.appendChild(bottom);
  }

  return box;
}

export default function AzureWaveform({
  audioUrl,
  words = [],
  phonemeAlphabet = "IPA",
  playSlice = null,
  simple = false,
  wordsHint = "Word labels show what Azure heard (each sound's top N-best guess), e.g. “ship” for “sheep”. ",
}: AzureWaveformProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const regionsRef = useRef<ReturnType<typeof RegionsPlugin.create> | null>(null);

  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const [zoom, setZoom] = useState(0);
  const [overlayMode, setOverlayMode] = useState<OverlayMode>("words");

  const hasTimedWords = words.some((w) => w.offset_ms != null && w.duration_ms != null && w.duration_ms > 0);
  const hasTimedPhonemes = words.some((w) =>
    w.phonemes.some((p) => p.offset_ms != null && p.duration_ms != null && p.duration_ms > 0),
  );

  // Create and load WaveSurfer for this clip (remounted via `key={audioUrl}` on new clips).
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const regions = RegionsPlugin.create();
    const timeline = TimelinePlugin.create({
      height: 18,
      timeInterval: 0.5,
      primaryLabelInterval: 1,
      style: { fontSize: "10px", color: "#64748b" },
    });

    const ws = WaveSurfer.create({
      container,
      url: audioUrl,
      height: 96,
      waveColor: "#64748b",
      progressColor: "#0284c7",
      cursorColor: "#dc2626",
      cursorWidth: 2,
      normalize: false,
      autoScroll: true,
      autoCenter: true,
      plugins: [regions, timeline],
    });

    wsRef.current = ws;
    regionsRef.current = regions;

    ws.on("ready", (dur) => {
      setDuration(dur);
      setReady(true);
    });
    ws.on("play", () => setPlaying(true));
    ws.on("pause", () => setPlaying(false));
    ws.on("finish", () => setPlaying(false));
    ws.on("timeupdate", (t) => setCurrentTime(t));

    regions.on("region-clicked", (region, e) => {
      e.stopPropagation();
      region.play(true);
    });

    return () => {
      ws.destroy();
      wsRef.current = null;
      regionsRef.current = null;
    };
  }, [audioUrl]);

  // Apply playback rate (preserving pitch).
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || !ready) return;
    ws.setPlaybackRate(speed, true);
  }, [speed, ready]);

  // Apply horizontal zoom (0 = fit to container width).
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || !ready) return;
    ws.zoom(zoom);
  }, [zoom, ready]);

  // Draw Azure word or phoneme regions over the waveform.
  useEffect(() => {
    const regions = regionsRef.current;
    if (!regions || !ready) return;

    regions.clearRegions();
    if (overlayMode === "off" || words.length === 0) return;

    if (overlayMode === "words") {
      for (const w of words) {
        if (w.offset_ms == null || w.duration_ms == null || w.duration_ms <= 0) continue;
        const errPart = w.error_type !== "None" ? ` [${w.error_type.slice(0, 3)}]` : "";
        // The word as heard ("ship" for a reference "sheep").
        const label = heardLabel(w, phonemeAlphabet).text;
        regions.addRegion({
          start: w.offset_ms / 1000,
          end: (w.offset_ms + w.duration_ms) / 1000,
          color: regionColor(w.accuracy_score, w.error_type),
          content: makeRegionLabel(`${label}${errPart}`),
          drag: false,
          resize: false,
        });
      }
    } else if (overlayMode === "phonemes") {
      for (const w of words) {
        for (const p of w.phonemes) {
          if (p.offset_ms == null || p.duration_ms == null || p.duration_ms <= 0) continue;
          const label = formatPhoneme(p.phoneme, phonemeAlphabet);
          regions.addRegion({
            start: p.offset_ms / 1000,
            end: (p.offset_ms + p.duration_ms) / 1000,
            color: regionColor(p.accuracy_score),
            content: makePhonemeRegionContent(label, p.accuracy_score),
            avoidOverlapping: false,
            drag: false,
            resize: false,
          });
        }
      }
    }
  }, [words, phonemeAlphabet, overlayMode, ready]);

  // Support playing a specific slice triggered by clicking a word/phoneme below.
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || !ready || !playSlice) return;
    if (playSlice.endMs <= playSlice.startMs) return;
    void ws.play(playSlice.startMs / 1000, playSlice.endMs / 1000);
  }, [playSlice, ready]);

  const togglePlay = () => {
    const ws = wsRef.current;
    if (!ws || !ready) return;
    void ws.playPause();
  };

  return (
    <div className="flex flex-col gap-2 rounded border border-gray-300 bg-white p-2.5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-700">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            disabled={!ready}
            className="rounded bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-50"
          >
            {playing ? "❚❚ Pause" : "▶ Play"}
          </button>

          {!simple && (<>
          <span className="font-mono text-gray-600">
            {currentTime.toFixed(2)}s / {duration.toFixed(2)}s
          </span>

          <label className="flex items-center gap-1">
            <span className="text-gray-500">Speed:</span>
            {SPEED_OPTIONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSpeed(r)}
                className={`rounded px-1.5 py-0.5 border ${
                  speed === r
                    ? "border-sky-600 bg-sky-100 text-sky-900 font-semibold"
                    : "border-gray-300 bg-gray-50 text-gray-700 hover:bg-gray-100"
                }`}
              >
                {r}×
              </button>
            ))}
          </label>

          <label className="flex items-center gap-1.5">
            <span className="text-gray-500">Zoom:</span>
            <input
              type="range"
              min={0}
              max={400}
              step={20}
              value={zoom}
              disabled={!ready}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-24"
              aria-label="Waveform zoom"
            />
            <span className="w-10 text-gray-500">{zoom === 0 ? "Fit" : `${zoom}px/s`}</span>
          </label>
          </>)}
        </div>

        {hasTimedWords && (
          <div className="flex items-center gap-1">
            <span className="text-gray-500">Overlay:</span>
            {(["words", "phonemes", "off"] as const).map((mode) => {
              const disabled = mode === "phonemes" && !hasTimedPhonemes;
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setOverlayMode(mode);
                    // Phoneme regions are short (~40-150 ms), so auto-zoom in a bit when switching to them.
                    if (mode === "phonemes" && zoom === 0 && !simple) setZoom(220);
                  }}
                  className={`rounded px-2 py-0.5 border capitalize disabled:opacity-40 ${
                    overlayMode === mode
                      ? "border-sky-600 bg-sky-100 text-sky-900 font-semibold"
                      : "border-gray-300 bg-gray-50 text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* WaveSurfer canvas */}
      <div
        ref={containerRef}
        className="w-full overflow-x-auto rounded border border-gray-200 bg-slate-50 px-1 py-1"
      />

      {hasTimedWords && overlayMode !== "off" && (
        <div className="text-[11px] text-gray-500">
          {overlayMode === "words" && wordsHint}
          Click any shaded {overlayMode === "phonemes" ? "phoneme" : "word"} on the waveform (or a word/phoneme chip
          below) to play just that slice.
        </div>
      )}
    </div>
  );
}
