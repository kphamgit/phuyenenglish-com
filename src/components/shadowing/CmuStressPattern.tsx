import { useEffect, useState } from "react";
import api from "../../api";

// A stress word's pattern in the CMU dictionary, shown next to it in Shadowing when "Use reference
// voice" is unticked (the dictionary then decides which syllable should be stressed), e.g.
// "(using CMU dictionary: a·POL·o·gy)". From Django's /api/shadowing/word_stress/ (VietDictionary's CMU
// entries): the first pronunciation is the one the analyzer uses; another one (record → REC·ord)
// is shown as "also", since the teacher may need the reference voice for it.

interface Pronunciation { arpabet: string; stresses: number[]; hyphenated: string[] | null }
interface Lookup { found: boolean; pronunciations: Pronunciation[] }

// Looked-up words (lower case), kept while the page is open: a word is asked for once.
const cache = new Map<string, Promise<Lookup>>();
const lookup = (word: string): Promise<Lookup> => {
    let hit = cache.get(word);
    if (!hit) {
        hit = api.get<Lookup>("/api/shadowing/word_stress/", { params: { word } }).then((res) => res.data);
        hit.catch(() => cache.delete(word)); // not kept: asked again next time
        cache.set(word, hit);
    }
    return hit;
};

// "a·POL·o·gy": the primary-stressed syllable in capitals. Without spelled syllables, one mark
// per syllable: "o·O·o·o".
const patternText = (p: Pronunciation) => {
    const parts = p.hyphenated ?? p.stresses.map(() => "o");
    return parts.map((s, i) => (p.stresses[i] === 1 ? s.toUpperCase() : s)).join("·");
};

type State = { word: string } & (
    | { status: "loading" }
    | { status: "error" }
    | { status: "done"; result: Lookup }
);

export default function CmuStressPattern({ word }: { word: string }) {
    const key = word.trim().toLowerCase();
    const [state, setState] = useState<State | null>(null);

    useEffect(() => {
        if (!key) return;
        let cancelled = false;
        // Waits for the teacher to stop typing before asking.
        const timer = window.setTimeout(() => {
            setState({ word: key, status: "loading" });
            lookup(key)
                .then((result) => { if (!cancelled) setState({ word: key, status: "done", result }); })
                .catch(() => { if (!cancelled) setState({ word: key, status: "error" }); });
        }, 400);
        return () => { cancelled = true; window.clearTimeout(timer); };
    }, [key]);

    if (!key || !state || state.word !== key) return null;
    if (state.status === "loading") return <span className="text-sm text-gray-500">(using CMU dictionary: …)</span>;
    if (state.status === "error") {
        return <span className="text-sm text-gray-500">(using CMU dictionary: couldn't look it up)</span>;
    }
    const [first, ...others] = state.result.pronunciations;
    if (!state.result.found || !first) {
        return (
            <span className="text-sm font-semibold text-amber-700"
                title="Words missing from the dictionary have no syllables to check: tick Use reference voice">
                (not in the CMU dictionary: its stress isn't checked)
            </span>
        );
    }
    if (first.stresses.length < 2) {
        return <span className="text-sm text-gray-500">(using CMU dictionary: one syllable, no stress to check)</span>;
    }
    return (
        <span className="text-sm text-gray-700" title={`ARPAbet: ${first.arpabet}`}>
            (using CMU dictionary: <strong className="text-red-700">{patternText(first)}</strong>
            {others.length > 0 && (
                <span className="text-gray-500"
                    title="The dictionary's first pronunciation is used: tick Use reference voice if the sentence needs the other one">
                    ; also {others.map(patternText).join(", ")}
                </span>
            )}
            )
        </span>
    );
}
