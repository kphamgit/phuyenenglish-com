import AzureWaveform from "../azurePronunciation/AzureWaveform";
import type { AzureWordResult } from "../azurePronunciation/azurePronClient";
import { targetSoundsText, type SlowSpeakingBreak, type SlowSpeakingResult, type SlowSpeakingWord } from "./slowSpeakingClient";

// A Slow Speaking verdict: passed or not, then the sentence as it was judged, word by word, with
// each break between two words: each word that ends with a target sound shows what was heard for it
// (green: good, red: wrong); the others are practice (grey), as are the breaks that aren't targets. Then the tips, and the take's waveform
// with the words shaded. Used by the student's view.
export default function SlowSpeakingResultView({ result, audioUrl }: { result: SlowSpeakingResult; audioUrl?: string }) {
  // The words as the teacher wrote them ("He", not the scorer's "he").
  const written = result.sentence.split(" ");
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <p className={`m-0 text-3xl font-bold ${result.passed ? "text-green-700" : "text-red-700"}`}>
        {result.passed ? "✓ Passed" : "Try again"}
      </p>
      <p className="m-0 text-sm text-gray-700">
        {result.words_passed ? "✓" : "✗"} the ending {targetSoundsText(result.target_sound).replace(" and ", " or ")}
        {" · "}
        {result.breaks_passed === null
          ? "the breaks couldn't be checked"
          : `${result.breaks_passed ? "✓" : "✗"} ${result.target_breaks ? "a clear pause at every |" : "a clear pause after every word"}`}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-x-1 gap-y-2" aria-label="Your words and the pauses between them">
        {result.items.map((w, i) => (
          <span key={w.index} className="flex items-center gap-1">
            <WordChip word={w} label={written[i] ?? w.target} />
            {i < result.items.length - 1 && <BreakChip b={result.breaks.find((b) => b.index === i)} />}
          </span>
        ))}
      </div>

      {result.feedback.length > 0 && (
        <ul className="m-0 pl-5 list-disc text-left text-sm text-gray-800">
          {result.feedback.map((f, i) => <li key={i}>{f}</li>)}
        </ul>
      )}

      {audioUrl && (
        <div className="w-full text-left">
          <AzureWaveform
            simple
            key={audioUrl}
            audioUrl={audioUrl}
            words={waveformWords(result)}
            wordsHint="Each shaded part is one of your words: green, its ending was good; red, it wasn't; grey, practice (no target sound at its end). The gaps between them are your pauses. "
          />
        </div>
      )}
    </div>
  );
}

function WordChip({ word: w, label }: { word: SlowSpeakingWord; label: string }) {
  if (!w.counts) {
    return (
      <span className="rounded-md bg-gray-100 px-2 py-1 text-lg text-gray-600" title="Practice: no target sound at its end">
        {label}
      </span>
    );
  }
  const heard = w.missing
    ? "not heard"
    : w.target_heard === ""
      ? `/${w.target_sound}/ not heard`
      : w.target_heard && w.target_heard !== w.target_sound
        ? `/${w.target_heard}/ for /${w.target_sound}/`
        : `/${w.target_sound}/`;
  return (
    <span
      className={`flex flex-col items-center rounded-md px-2 py-1 ${w.passed ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}
      title={w.tip ?? undefined}
    >
      <span className="text-lg font-bold">{w.passed ? "✓" : "✗"} {label}</span>
      <span className="font-mono text-xs">{heard}</span>
    </span>
  );
}

function BreakChip({ b }: { b: SlowSpeakingBreak | undefined }) {
  if (!b) return <span className="px-1 text-gray-400">·</span>;
  // Not a pair to say apart: measured, but it doesn't count.
  if (b.counts === false) return <span className="px-1 text-gray-400" title="Not checked: no pause needed here">·</span>;
  const label = b.verdict === null ? "?" : b.verdict === "separated" ? "pause ✓" : "linked ✗";
  const ms = b.break_ms !== null ? ` ${Math.round(b.break_ms)} ms` : "";
  return (
    <span
      className={`rounded px-1 text-xs ${b.verdict === "separated" ? "text-green-700" : b.verdict === "joined" ? "bg-red-50 font-semibold text-red-700" : "text-gray-500"}`}
      title={b.feedback}
    >
      | {label}{ms} |
    </span>
  );
}

function waveformWords(result: SlowSpeakingResult): AzureWordResult[] {
  const written = result.sentence.split(" ");
  return result.items.flatMap((w, i) => {
    const start = w.start_ms ?? 0;
    const end = w.end_ms ?? 0;
    if (w.missing || end <= start) return [];
    return [{
      word: w.counts ? `${written[i] ?? w.target} ${w.passed ? "✓" : "✗"}` : (written[i] ?? w.target),
      accuracy_score: w.counts ? (w.passed ? 100 : 0) : null,
      error_type: "None",
      prosody_errors: [],
      offset_ms: start,
      duration_ms: end - start,
      syllables: [],
      phonemes: [],
    }];
  });
}
