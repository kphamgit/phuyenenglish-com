import { useEffect, useId, useState } from "react";
import api from "../../api";
import { renderVietPron } from "../vietPron";

// A code picked instead of a word's usual one. index: the word's place in the sentence, as Django
// splits it (runs of letters and apostrophes).
export interface VietPick { index: number; word: string; code: string }

interface VietOption {
    code: string;
    kind: "main" | "clear_t" | "alternative";
    pos: string | null; // part of speech of the dictionary entry it's from
}
interface WordOptions { word: string; code: string | null; options: VietOption[] }

const KIND_LABEL: Record<VietOption["kind"], string> = { main: "", clear_t: "clear T", alternative: "alternative" };

// Live Shadowing, teacher: every Vietnamese code of each word of the sentence
// (/api/shadowing/viet_options/), to pick the one sent to the students. The first is the word's
// usual code, sent unless another is picked.
export default function VietCodePicker({ sentence, shownWords, picks, onPick }: {
    sentence: string;
    shownWords: Set<string>; // lower case: the words whose code the students see
    picks: VietPick[];
    onPick: (picks: VietPick[], word: string) => void;
}) {
    const id = useId();
    const [loaded, setLoaded] = useState<{ sentence: string; words: WordOptions[] } | null>(null);
    const [failed, setFailed] = useState(false);
    const [reloads, setReloads] = useState(0);

    // Ask once the teacher stops typing; an answer for an older sentence is ignored.
    useEffect(() => {
        let current = true;
        const timer = setTimeout(() => {
            setFailed(false);
            api.post("/api/shadowing/viet_options/", { sentence })
                .then((res) => { if (current) setLoaded({ sentence, words: res.data.words as WordOptions[] }); })
                .catch((err) => {
                    console.error("Shadowing: loading the Vietnamese codes failed:", err);
                    if (current) setFailed(true);
                });
        }, 600);
        return () => { current = false; clearTimeout(timer); };
    }, [sentence, reloads]);

    const words = loaded?.sentence === sentence ? loaded.words : null;
    const pick = (index: number, word: WordOptions, code: string) => {
        const others = picks.filter((p) => p.index !== index);
        onPick(code === word.code ? others : [...others, { index, word: word.word, code }], word.word);
    };

    return (
        <fieldset className="flex flex-col gap-2 rounded-md border border-gray-400 p-3">
            <legend className="px-1 text-sm font-semibold">Vietnamese Codes</legend>
            <div className="flex flex-wrap items-center gap-2">
                <p className="m-0 text-sm text-gray-700">
                    Pick the code the students get for each word. Greyed words aren't shown to them: tick the word
                    under Word Stress, or pick its code here, to show it.
                </p>
                <button
                    type="button"
                    onClick={() => setReloads((n) => n + 1)}
                    title="Load the codes again, e.g. after changing the dictionary"
                    className="rounded-md border border-gray-400 bg-white px-2 py-1 text-sm hover:bg-gray-100"
                >
                    Reload
                </button>
            </div>
            {failed && <p className="m-0 text-sm text-red-700">Couldn't load the codes. The students get each word's usual code.</p>}
            {!words && !failed && <p className="m-0 text-sm text-gray-500">Loading the codes…</p>}
            {words && words.length > 0 && (
                <div className="max-w-full overflow-x-auto">
                    <table className="border-collapse">
                        <thead>
                            <tr>
                                {words.map((w, i) => (
                                    <th key={i} scope="col" className="border border-gray-300 bg-gray-50 px-2 py-1 text-sm font-semibold">
                                        {w.word}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                {words.map((w, i) => {
                                    const shown = shownWords.has(w.word.toLowerCase());
                                    const selected = picks.find((p) => p.index === i)?.code ?? w.code;
                                    return (
                                        <td key={i} className={`border border-gray-300 bg-white px-2 py-1 align-top ${shown ? "" : "opacity-50"}`}>
                                            {w.options.length === 0 ? (
                                                <span className="text-sm text-gray-500">no code</span>
                                            ) : (
                                                <div role="radiogroup" aria-label={`Vietnamese code of “${w.word}”`} className="flex flex-col gap-1">
                                                    {w.options.map((o) => {
                                                        // Its entry's part of speech, when the word's options come from several.
                                                        const note = [
                                                            KIND_LABEL[o.kind],
                                                            w.options.some((x) => x.pos !== o.pos) ? o.pos : "",
                                                        ].filter(Boolean).join(", ");
                                                        return (
                                                            <label key={o.code} className="flex cursor-pointer items-center gap-1 whitespace-nowrap">
                                                                <input
                                                                    type="radio"
                                                                    name={`${id}-${i}`}
                                                                    checked={o.code === selected}
                                                                    onChange={() => pick(i, w, o.code)}
                                                                />
                                                                <span className="font-serif text-[#5a3825]">{renderVietPron(o.code)}</span>
                                                                {note && <span className="text-xs text-gray-500">({note})</span>}
                                                            </label>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </td>
                                    );
                                })}
                            </tr>
                        </tbody>
                    </table>
                </div>
            )}
        </fieldset>
    );
}
