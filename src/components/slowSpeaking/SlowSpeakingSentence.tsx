import { useEffect, useState } from "react";
import api from "../../api";
import { formatPhoneme, joinSounds } from "../azurePronunciation/phonemeAliases";
import { targetSoundsText } from "./slowSpeakingClient";

// A Slow Speaking sentence, for the live view and the quiz question (format 17): a table with the
// words in the upper row and each word's IPA (CMU dictionary, through the phoneme aliases) under it.
// A "|" (one of the teacher's target breaks) is a column of its own across both rows. A word's last
// sound is in bold red when it's one of the target sounds.
export default function SlowSpeakingSentence({ words, breakAfter, targetSound }: {
  words: string[];
  breakAfter: (i: number) => boolean; // a "|" after word i
  targetSound: string; // "z", or two: "s,z"
}) {
  // Each word's IPA sounds, in the words' order; [] = not in the dictionary.
  // Kept with the words they're for, so another sentence shows none until its own arrive.
  const [loaded, setLoaded] = useState<{ key: string; phonemes: string[][] } | null>(null);
  const wordsKey = JSON.stringify(words);
  const ipa = loaded?.key === wordsKey ? loaded.phonemes : [];

  useEffect(() => {
    const list: string[] = JSON.parse(wordsKey);
    if (!list.length) return;
    let current = true;
    api.post<{ phonemes: string[][] }>("/api/ipa/words/", { words: list })
      .then((res) => { if (current) setLoaded({ key: wordsKey, phonemes: res.data.phonemes }); })
      .catch((err) => console.error("SlowSpeakingSentence: loading the IPA failed:", err));
    return () => { current = false; };
  }, [wordsKey]);

  const targets = targetSound.split(",").map((s) => s.trim()).filter(Boolean);

  return (
    <div className="max-w-full overflow-x-auto">
      <table className="mx-auto border-collapse">
        <tbody>
          <tr>
            {words.map((w, i) => [
              <td key={i} className="px-3 text-center whitespace-nowrap text-3xl font-bold tracking-wide text-gray-900">{w}</td>,
              i < words.length - 1 && breakAfter(i) && (
                <td key={`${i}|`} rowSpan={2} className="px-1 text-center align-middle text-3xl text-orange-600" aria-label="pause">|</td>
              ),
            ])}
          </tr>
          <tr>
            {words.map((_, i) => (
              <td key={i} className="px-3 pt-1 text-center whitespace-nowrap font-mono text-lg text-blue-800">
                {ipa[i]?.length ? <>/<WordSounds phonemes={ipa[i]} targets={targets} />/</> : ""}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** The line under the sentence: say each word clearly, don't link, make the final sounds clear. */
export function SlowSpeakingInstruction({ targetSound }: { targetSound: string }) {
  return (
    <p className="m-0 text-base text-gray-800">
      Nói từng chữ một rõ ràng. Không nối âm.
      {targetSound && (
        <>
          {" "}Phát âm rõ các âm cuối{" "}
          <span className="font-mono text-xl font-bold text-orange-800">{targetSoundsText(targetSound).replace(" and ", ", ")}</span>
        </>
      )}
    </p>
  );
}

// A word's sounds, joined as students read them ("THɪs"); its last sound in bold red when it is one
// of the target sounds (the final /s/, /z/ or /ʃ/ to make clear).
function WordSounds({ phonemes, targets }: { phonemes: string[]; targets: string[] }) {
  const text = joinSounds(phonemes);
  const last = phonemes[phonemes.length - 1].replace(/^[ˈˌ]/, "");
  if (!targets.includes(last)) return <>{text}</>;
  const label = formatPhoneme(last); // joinSounds ends with it
  return (
    <>
      {text.slice(0, text.length - label.length)}
      <span className="font-bold text-red-600">{label}</span>
    </>
  );
}
