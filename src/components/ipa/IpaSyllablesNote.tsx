// Collapsible accordion explaining IPA phonemes and syllable structure (onset, nucleus, coda).
export default function IpaSyllablesNote() {
  const codeCls = "font-semibold text-gray-800";

  return (
    <details className="rounded border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600 leading-relaxed">
      <summary className="cursor-pointer font-semibold text-gray-800 select-none">
        About IPA phonemes and syllables
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        <p className="m-0">
          A <b>phoneme</b> is the <b>smallest distinct unit of sound</b> in a language that can change the meaning of a
          word. A phoneme is a <i>sound</i>, not a letter — one phoneme can be spelled with multiple letters (e.g.{" "}
          <code className={codeCls}>sh</code> is 2 letters, but 1 phoneme <code className={codeCls}>/ʃ/</code>; “watch”
          has 5 letters, but only 3 phonemes <code className={codeCls}>/w ɑː tʃ/</code>).
        </p>
        <ul className="m-0 pl-5 list-disc flex flex-col gap-0.5">
          <li>
            <b>Vowel phoneme examples:</b> <span className="font-semibold text-red-700">/iː/</span> vs.{" "}
            <span className="font-semibold text-red-700">/ɪ/</span> (“sheep”{" "}
            <code className={codeCls}>/ʃiːp/</code> vs. “ship” <code className={codeCls}>/ʃɪp/</code>);{" "}
            <span className="font-semibold text-red-700">/æ/</span> vs.{" "}
            <span className="font-semibold text-red-700">/ɛ/</span> (“bad”{" "}
            <code className={codeCls}>/bæd/</code> vs. “bed” <code className={codeCls}>/bɛd/</code>).
          </li>
          <li>
            <b>Consonant phoneme examples:</b> <span className="font-semibold text-red-700">/z/</span> vs.{" "}
            <span className="font-semibold text-red-700">/s/</span> (“eyes”{" "}
            <code className={codeCls}>/aɪz/</code> vs. “ice” <code className={codeCls}>/aɪs/</code>);{" "}
            <span className="font-semibold text-red-700">/ʃ/</span> vs.{" "}
            <span className="font-semibold text-red-700">/tʃ/</span> (“ship”{" "}
            <code className={codeCls}>/ʃɪp/</code> vs. “chip” <code className={codeCls}>/tʃɪp/</code>);{" "}
            <span className="font-semibold text-red-700">/θ/</span> vs.{" "}
            <span className="font-semibold text-red-700">/ð/</span> (“thin”{" "}
            <code className={codeCls}>/θɪn/</code> vs. “this” <code className={codeCls}>/ðɪs/</code>).
          </li>
        </ul>
        <p className="m-0">
          In linguistics, a <b>syllable</b> is a structured group of one or more <b>phonemes</b> built around a central
          peak (usually a vowel). A syllable has up to three parts:
        </p>
        <ol className="m-0 pl-5 list-decimal flex flex-col gap-1">
          <li>
            <b>Onset</b> <i>(optional)</i> — the consonant phoneme(s) before the vowel.
          </li>
          <li>
            <b>Nucleus</b> <i>(required)</i> — the vowel phoneme (or a syllabic consonant like{" "}
            <code className={codeCls}>/l̩/</code> in “bottle” or <code className={codeCls}>/n̩/</code> in “button”).
          </li>
          <li>
            <b>Coda</b> <i>(optional)</i> — the consonant phoneme(s) after the vowel.
          </li>
        </ol>
        <div>
          <div className="font-semibold text-gray-800 mb-1">Examples</div>
          <ul className="m-0 pl-5 list-disc flex flex-col gap-0.5">
            <li>
              <span className="font-semibold text-red-700">/iː/</span> → 1 phoneme, 1 syllable (nucleus only)
            </li>
            <li>
              <span className="font-semibold text-red-700">/iːz/</span> (“ease”) → 2 phonemes, 1 syllable (nucleus{" "}
              <code className={codeCls}>/iː/</code> + coda <code className={codeCls}>/z/</code>)
            </li>
            <li>
              <span className="font-semibold text-red-700">/ʃiːp/</span> (“sheep”) → 3 phonemes, 1 syllable (onset{" "}
              <code className={codeCls}>/ʃ/</code> + nucleus <code className={codeCls}>/iː/</code> + coda{" "}
              <code className={codeCls}>/p/</code>)
            </li>
            <li>
              <span className="font-semibold text-red-700">/stɹɛŋθs/</span> (“strengths”) → 7 phonemes, still{" "}
              <b>1 syllable</b> (onset <code className={codeCls}>/stɹ/</code> + nucleus{" "}
              <code className={codeCls}>/ɛ/</code> + coda <code className={codeCls}>/ŋθs/</code>)
            </li>
            <li>
              <span className="font-semibold text-red-700">/nˈeɪ-ʃən/</span> (“nation”) → 5 phonemes,{" "}
              <b>2 syllables</b> (<code className={codeCls}>/neɪ/</code> + <code className={codeCls}>/ʃən/</code>)
            </li>
          </ul>
        </div>
        <p className="m-0">
          So a syllable isn't just any random collection of phonemes — it is an <b>ordered unit anchored by one vowel
          (nucleus)</b>, which is also why PhonicsAnalyser counts syllables by counting vowel phonemes.
        </p>
      </div>
    </details>
  );
}
