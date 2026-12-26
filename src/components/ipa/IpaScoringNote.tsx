// Collapsible accordion explaining how the isolated IPA Training pipeline parses, plays, and scores takes.
export default function IpaScoringNote() {
  return (
    <details className="rounded border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600 leading-relaxed">
      <summary className="cursor-pointer font-semibold text-gray-800 select-none">
        How the IPA assessment pipeline works
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        <p className="m-0">
          The IPA pipeline is completely separate from Phonics spelling lookups, and dispatches cleanly into
          PhonicsAnalyser's two isolated scoring pipelines (sharing one loaded Wav2Vec2 model):{" "}
          <b>single IPA phonemes</b> → <b>Pipeline A (Individual Sounds)</b> and <b>multi-phoneme IPA words</b> →{" "}
          <b>Pipeline B (Words)</b>. In both cases, <b>audio clips are for imitation only — scoring is 100%
          speaker-independent</b> and never compares a student's recording against any reference{" "}
          <code className="font-semibold text-gray-800">.wav</code> file.
        </p>
        <ol className="m-0 pl-5 list-decimal flex flex-col gap-1.5">
          <li>
            <b>Direct standard US English IPA (no spelling dictionary).</b> Unlike Phonics (which looks up English
            spellings in <code className="font-semibold text-gray-800">espeak-ng</code>), IPA Training reads standard
            US English IPA phonemes directly. It strips <code className="font-semibold text-gray-800">/.../</code>,
            treats <code className="font-semibold text-gray-800">-</code> /{" "}
            <code className="font-semibold text-gray-800">.</code> as visual syllable breaks, and accepts stress marks{" "}
            <code className="font-semibold text-gray-800">ˈ</code> /{" "}
            <code className="font-semibold text-gray-800">ˌ</code> cleanly for pasted dictionary IPA and{" "}
            <code className="font-semibold text-gray-800">espeak-ng</code> model playback (e.g.{" "}
            <span className="font-semibold text-red-700">nˈeɪ-ʃən</span>,{" "}
            <span className="font-semibold text-red-700">ə-bˈaʊt</span>,{" "}
            <span className="font-semibold text-red-700">tˈiː-tʃɚ</span>,{" "}
            <span className="font-semibold text-red-700">wˈɑːtʃɪz</span>) — without scoring stress.{" "}
            <span className="text-gray-500">
              (The custom shorthands in <code className="font-semibold text-gray-700">aliases.json</code> work too, e.g.{" "}
              <code className="font-semibold text-gray-700">sh</code> = ʃ, <code className="font-semibold text-gray-700">ee</code> = iː,{" "}
              <code className="font-semibold text-gray-700">th</code> = θ, <code className="font-semibold text-gray-700">TH</code> = ð: the
              “Your twists” buttons. Where two letters of a shorthand are really two sounds, put a hyphen between
              them: <code className="font-semibold text-gray-700">æt-hoʊm</code>, not æthoʊm (that would be æθoʊm).)
            </span>
          </li>
          <li>
            <b>Playback audio (<code className="font-semibold text-gray-800">assets/ipa/</code>, imitation only).</b>{" "}
            When students click Play, clips are looked up in order: (1) explicit entries in{" "}
            <code className="font-semibold text-gray-800">assets/ipa/clips.json</code>, (2) voicing folders for single
            consonants (<code className="font-semibold text-gray-800">assets/ipa/voiceless/</code> and{" "}
            <code className="font-semibold text-gray-800">assets/ipa/voiced/</code>, case-checked so{" "}
            <code className="font-semibold text-gray-800">th</code> /θ/ and{" "}
            <code className="font-semibold text-gray-800">TH</code> /ð/ never clash), (3) built-in ASCII slugs in{" "}
            <code className="font-semibold text-gray-800">assets/ipa/</code> (e.g.{" "}
            <code className="font-semibold text-gray-800">ee.wav</code>,{" "}
            <code className="font-semibold text-gray-800">sh.wav</code>), (4) direct ASCII filenames in{" "}
            <code className="font-semibold text-gray-800">assets/ipa/</code> or{" "}
            <code className="font-semibold text-gray-800">assets/ipa/words/</code>, and (5) offline{" "}
            <code className="font-semibold text-gray-800">espeak-ng</code> synthesis fallback. Coaching video links are
            stored separately in <code className="font-semibold text-gray-800">assets/ipa/videos.json</code>.
          </li>
          <li>
            <b>Segmentation &amp; Wav2Vec2 scoring.</b> A single IPA sound or multi-phoneme item is scored as one clip; a
            sequence (e.g. <span className="font-semibold text-red-700">ʃɪp, ʃiːp</span>) is split at inter-item pauses.{" "}
            <b>wav2vec2</b> (<code className="font-semibold text-gray-800">facebook/wav2vec2-lv-60-espeak-cv-ft</code>)
            estimates per-20 ms phoneme probabilities and runs Viterbi CTC forced alignment to compute per-phoneme GOP
            scores (0–100). Each item's base score is <b>75% mean phoneme score + 25% sequence similarity</b>, minus a
            penalty for extra heard sounds.
          </li>
          <li>
            <b>Routing &amp; checks by item type.</b>
            <ul className="m-0 mt-1 pl-5 list-disc flex flex-col gap-0.5">
              <li>
                <b>Single IPA phonemes (1 phoneme)</b> (<span className="font-semibold text-red-700">iː</span>,{" "}
                <span className="font-semibold text-red-700">ʃ</span>,{" "}
                <span className="font-semibold text-red-700">ð</span>) → <b>Pipeline A</b> (
                <code className="font-semibold text-gray-800">sound_scorer.py</code>): applies isolated-consonant
                silence padding for single consonants and scores purely by Wav2Vec2 GOP (no reference clips, no word
                stress).
              </li>
              <li>
                <b>Multi-phoneme IPA items (2+ phonemes</b> — phonetic strings like{" "}
                <span className="font-semibold text-red-700">iːz</span>,{" "}
                <span className="font-semibold text-red-700">iːp</span>,{" "}
                <span className="font-semibold text-red-700">nˈeɪ-ʃən</span>,{" "}
                <span className="font-semibold text-red-700">wˈɑːtʃɪz</span>; they don't need to be real English
                words) → <b>Pipeline B</b> (
                <code className="font-semibold text-gray-800">word_scorer.py</code>): adds{" "}
                <b>final &amp; linking voiced consonant checks</b> (catching dropped or devoiced{" "}
                <code className="font-semibold text-gray-800">/z/ → /s/</code> using both model probabilities and
                acoustic vocal-cord voicing). It does not score word stress (handled by <b>Shadowing</b>) and does not
                run Phonics's letter-purity or final-<code className="font-semibold text-gray-800">/z/</code> timing
                checks.
              </li>
            </ul>
          </li>
          <li>
            <b>Optional Target phoneme mode.</b> Unlike Phonics, Target phoneme is optional in IPA and lets you pick
            either a <b>vowel or consonant</b> from the dropdown's standard IPA symbols (e.g.{" "}
            <code className="font-semibold text-gray-800">iː, ɪ, æ, eɪ, oʊ, ɚ</code> or{" "}
            <code className="font-semibold text-gray-800">z, ʃ, tʃ, θ, ð, ŋ</code>). When a Target phoneme is selected,{" "}
            <b>single IPA symbols (1 phoneme) appearing with multi-phoneme items (2+ phonemes)</b> (e.g.{" "}
            <span className="font-semibold text-red-700">ʃ, ʃ, nˈeɪ-ʃən</span> or{" "}
            <span className="font-semibold text-red-700">iː, iː, iːz</span>) are practice only and are{" "}
            <b>not scored</b>; only multi-phoneme items containing the target phoneme are scored (by that phoneme's GOP
            score alone; 70+ passes), and items without it are practice-only.
          </li>
        </ol>
      </div>
    </details>
  );
}
