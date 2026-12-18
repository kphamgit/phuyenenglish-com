// Teacher reference tab comparing Phonics Training and IPA Training (overlaps, differences, and when to use each).
export default function ComparePhonicsIpa() {
  const thCls = "border border-gray-300 bg-gray-100 px-3 py-2 text-left text-sm font-semibold text-gray-800";
  const tdFeature = "border border-gray-300 bg-gray-50 px-3 py-2 text-sm font-semibold text-gray-800 align-top whitespace-nowrap";
  const tdCls = "border border-gray-300 px-3 py-2 text-sm text-gray-700 align-top leading-relaxed";
  const codeCls = "font-semibold text-gray-900 bg-gray-100 px-1 rounded text-xs";

  return (
    <div className="flex flex-col gap-4 p-4 mt-[30px] bg-white rounded-b-md text-gray-800">
      <div>
        <h2 className="m-0 text-lg font-bold text-gray-900">Compare Phonics Training vs. IPA Training</h2>
        <p className="m-0 mt-1 text-sm text-gray-600">
          How the two pipelines in PhonicsAnalyser overlap, where they differ, and when to use each.
        </p>
      </div>

      {/* Where they overlap */}
      <section className="rounded-md border border-blue-200 bg-blue-50/60 p-3">
        <h3 className="m-0 mb-2 text-base font-semibold text-blue-900">Where they overlap</h3>
        <ul className="m-0 pl-5 list-disc flex flex-col gap-1 text-sm text-gray-700 leading-relaxed">
          <li>
            <b>Same speech model &amp; core scoring:</b> Both run{" "}
            <code className={codeCls}>facebook/wav2vec2-lv-60-espeak-cv-ft</code> with Viterbi CTC forced alignment and
            Goodness of Pronunciation (GOP) scoring (0–100).
          </li>
          <li>
            <b>Same pause-based word segmentation:</b> Multi-word drills in both use{" "}
            <code className={codeCls}>segment_word_utterances</code> (students pause briefly between items).
          </li>
          <li>
            <b>Same multi-phoneme voicing check:</b> English words in Phonics and multi-phoneme IPA items (2+ phonemes)
            in IPA share the same <b>final/linking consonant devoicing check</b> (using acoustic vocal-cord voicing).
          </li>
          <li>
            <b>Same live classroom workflow:</b> Both support teacher preview/playback, optional coaching YouTube videos
            (auto-filled from their own <code className={codeCls}>videos.json</code>), <b>Target phoneme</b> focus
            (required in Phonics, optional in IPA), live WebSocket send, student recording/scoring, and S3 storage (
            <code className={codeCls}>audios/student_phonics_recordings/</code> vs.{" "}
            <code className={codeCls}>audios/student_ipa_recordings/</code>).
          </li>
        </ul>
      </section>

      {/* Where they differ */}
      <section className="flex flex-col gap-2">
        <h3 className="m-0 text-base font-semibold text-gray-900">Where they differ</h3>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse bg-white">
            <thead>
              <tr>
                <th className={thCls}>Feature</th>
                <th className={thCls}>Phonics Training</th>
                <th className={thCls}>IPA Training</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={tdFeature}>What you type</td>
                <td className={tdCls}>
                  Normal English letters/digraphs &amp; spelled words (
                  <span className="font-semibold text-red-700">"z, z, lives"</span>,{" "}
                  <span className="font-semibold text-red-700">"ease, ease, easy"</span>,{" "}
                  <span className="font-semibold text-red-700">"s-, s-, miss"</span>, custom{" "}
                  <span className="font-semibold text-red-700">"v, v, sờ-v"</span>)
                </td>
                <td className={tdCls}>
                  Standard US English IPA symbols (1 phoneme) and <b>multi-phoneme IPA items</b> (2+ phonemes — phonetic
                  combinations that don't need to be real English words), e.g.{" "}
                  <span className="font-semibold text-red-700">"iː"</span>,{" "}
                  <span className="font-semibold text-red-700">"iː, iː, iːz"</span>,{" "}
                  <span className="font-semibold text-red-700">"iː, iː, iːp"</span>,{" "}
                  <span className="font-semibold text-red-700">"nˈeɪ-ʃən"</span>,{" "}
                  <span className="font-semibold text-red-700">"wˈɑːtʃɪz"</span>,{" "}
                  <span className="font-semibold text-red-700">"θ"</span>,{" "}
                  <span className="font-semibold text-red-700">"ð"</span>
                </td>
              </tr>
              <tr>
                <td className={tdFeature}>Expected sounds</td>
                <td className={tdCls}>
                  Checks <code className={codeCls}>custom_phonemes.json</code> first, then{" "}
                  <code className={codeCls}>espeak-ng</code>'s built-in English dictionary (spelling → IPA); single
                  letters use the built-in letter table.
                </td>
                <td className={tdCls}>
                  <b>No spelling dictionary</b> — reads standard US English IPA symbols directly (custom{" "}
                  <code className={codeCls}>aliases.json</code> shorthands are currently turned off and kept ready to
                  re-enable later).
                </td>
              </tr>
              <tr>
                <td className={tdFeature}>Word stress</td>
                <td className={tdCls}>
                  Automatically inferred from <code className={codeCls}>espeak-ng</code>'s dictionary (
                  <code className={codeCls}>ˈ</code>) for multi-syllable word chains; not judged in Target-phoneme focus.
                </td>
                <td className={tdCls}>
                  <b>Not scored</b> (handled by <b>Shadowing</b>). Marks <code className={codeCls}>ˈ</code> and{" "}
                  <code className={codeCls}>ˌ</code> are still accepted for pasted dictionary IPA and{" "}
                  <code className={codeCls}>espeak-ng</code> playback audio (e.g.{" "}
                  <span className="font-semibold text-red-700">nˈeɪ-ʃən</span>,{" "}
                  <span className="font-semibold text-red-700">ə-bˈaʊt</span>).
                </td>
              </tr>
              <tr>
                <td className={tdFeature}>Audio clips &amp; videos</td>
                <td className={tdCls}>
                  <code className={codeCls}>assets/phonics/letters/&#123;voiced,voiceless,viet&#125;/</code>,{" "}
                  <code className={codeCls}>assets/phonics/words/</code>,{" "}
                  <code className={codeCls}>assets/phonics/videos.json</code>
                </td>
                <td className={tdCls}>
                  <code className={codeCls}>assets/ipa/&#123;voiced,voiceless,words&#125;/</code>,{" "}
                  <code className={codeCls}>assets/ipa/clips.json</code>,{" "}
                  <code className={codeCls}>assets/ipa/videos.json</code> (completely separate)
                </td>
              </tr>
              <tr>
                <td className={tdFeature}>Reference .wav in scoring?</td>
                <td className={tdCls}>
                  <b>Never</b> in live Phonics drills or Phonics quiz questions (Target phoneme is always required, so
                  lead-in letters are practice-only and all scoring runs through the speaker-independent Word Pipeline).
                </td>
                <td className={tdCls}>
                  <b>Never</b> — 100% speaker-independent. Clips are strictly for playback and imitation.
                </td>
              </tr>
              <tr>
                <td className={tdFeature}>Special checks</td>
                <td className={tdCls}>
                  • <b>Final-/z/ voice-vs-hiss timing check</b> (<code className={codeCls}>ending_voicing.py</code>)
                  when the model isn't sure
                  <br />• Vocal-cord voicing check on middle/linking voiced consonants (e.g. “easy”)
                  <br />• Whole-word recognizability floor (&lt; 30 fails)
                </td>
                <td className={tdCls}>
                  • Per-phoneme GOP on every phoneme (or Target phoneme)
                  <br />• Final/linking consonant devoicing check on multi-phoneme IPA items (2+ phonemes); word stress
                  is left to Shadowing
                  <br />• Isolated single IPA phonemes (1 phoneme) route through the dedicated Sound Pipeline (no
                  final-/z/ timing check)
                </td>
              </tr>
              <tr>
                <td className={tdFeature}>Target phoneme mode</td>
                <td className={tdCls}>
                  <b>Always required</b> (consonants only; auto-selected when unambiguous). Binary <b>pass/fail</b>{" "}
                  verdict (<code className={codeCls}>question_scorer.py</code>) — only real/custom words with the target
                  phoneme count; individual lead-in letters (e.g.{" "}
                  <span className="font-semibold text-red-700">"z, z, his"</span>) are practice only and aren't scored.
                </td>
                <td className={tdCls}>
                  <b>Optional — vowels AND consonants</b> (e.g. <code className={codeCls}>iː</code> in{" "}
                  <span className="font-semibold text-red-700">"iː, iː, iːz"</span> /{" "}
                  <span className="font-semibold text-red-700">"iː, iː, iːp"</span>, or{" "}
                  <code className={codeCls}>ʃ</code> in{" "}
                  <span className="font-semibold text-red-700">"ʃ, ʃ, nˈeɪ-ʃən"</span>). When selected alongside
                  multi-phoneme items (2+ phonemes), single IPA symbols (1 phoneme) are practice only and aren't scored;
                  only multi-phoneme items with the target phoneme are scored (70+ passes).
                </td>
              </tr>
              <tr>
                <td className={tdFeature}>Single-item &amp; letters-only rule</td>
                <td className={tdCls}>
                  Requires <b>at least one word</b> + a Target phoneme (<span className="font-semibold text-red-700">"ease"</span>,{" "}
                  <span className="font-semibold text-red-700">"z, z, ease"</span>). Letters-only strings (
                  <span className="font-semibold text-red-700">"z, z, z"</span>) can be played aloud with{" "}
                  <b>▶ Play string</b>, but can't be sent or scored.
                </td>
                <td className={tdCls}>
                  Single IPA sounds <b>are</b> allowed (<span className="font-semibold text-red-700">"iː"</span>,{" "}
                  <span className="font-semibold text-red-700">"ʃ"</span>,{" "}
                  <span className="font-semibold text-red-700">"ð"</span>).
                </td>
              </tr>
              <tr>
                <td className={tdFeature}>Student result display</td>
                <td className={tdCls}>
                  In letter-lead-in chants (<span className="font-semibold text-red-700">"z, z, is"</span>), students
                  see <b>only the word</b> (teachers see all items); in all-word drills (
                  <span className="font-semibold text-red-700">"ease, ease, easy"</span>), students see all words.
                </td>
                <td className={tdCls}>
                  Students see <b>every</b> IPA item (single lead-in symbols and items without the Target phoneme are
                  marked as practice).
                </td>
              </tr>
              <tr>
                <td className={tdFeature}>Quiz questions</td>
                <td className={tdCls}>
                  Has a dedicated Phonics Quiz Question type (<code className={codeCls}>question_scorer.py</code>).
                </td>
                <td className={tdCls}>Live IPA Training tab only (no separate quiz question type).</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Practical rule of thumb */}
      <section className="rounded-md border border-teal-200 bg-teal-50/70 p-3">
        <h3 className="m-0 mb-2 text-base font-semibold text-teal-900">When to use which</h3>
        <ul className="m-0 pl-5 list-disc flex flex-col gap-1 text-sm text-gray-700 leading-relaxed">
          <li>
            Use <b>Phonics</b> for <b>English spelling-to-sound chants &amp; word drills</b> (
            <span className="font-semibold text-red-700">"z, z, lives"</span>,{" "}
            <span className="font-semibold text-red-700">"s-, s-, miss"</span>,{" "}
            <span className="font-semibold text-red-700">"ease, ease, easy"</span>) and <b>final-/z/ quizzes</b> where
            every drill focuses on one required consonant Target phoneme (pass/fail) and the voice-vs-hiss timing check (
            <code className={codeCls}>ending_voicing.py</code>) shines.
          </li>
          <li>
            Use <b>IPA Training</b> when you want <b>isolated single phonemes</b> (
            <span className="font-semibold text-red-700">"iː"</span>,{" "}
            <span className="font-semibold text-red-700">"ʃ"</span>,{" "}
            <span className="font-semibold text-red-700">"ð"</span>) or <b>phonetic sound drills</b> that don't rely
            on English spelling or meaning — e.g. <b>multi-phoneme IPA combinations</b> (
            <span className="font-semibold text-red-700">"iː, iː, iːz"</span>,{" "}
            <span className="font-semibold text-red-700">"iː, iː, iːp"</span>), <b>vowel contrasts</b> (
            <span className="font-semibold text-red-700">ʃɪp, ʃiːp</span>; <code className={codeCls}>iː</code> vs.{" "}
            <code className={codeCls}>ɪ</code>), <b>/θ/ vs. /ð/ minimal pairs</b>, <b>heteronyms</b> (“she lives” with{" "}
            <code className={codeCls}>ɪ</code> vs. “nine lives” with <code className={codeCls}>aɪ</code> without
            fighting <code className={codeCls}>espeak-ng</code>), or <b>custom multi-syllable phoneme drills</b> (
            <span className="font-semibold text-red-700">nˈeɪ-ʃən</span>,{" "}
            <span className="font-semibold text-red-700">ə-bˈaʊt</span>,{" "}
            <span className="font-semibold text-red-700">wˈɑːtʃɪz</span>). For <b>word stress and melody patterns</b>,
            use <b>Shadowing</b>.
          </li>
        </ul>
      </section>

      {/* Backend Pipeline Architecture: Shared Core -> Pipeline A vs Pipeline B */}
      <section className="flex flex-col gap-3">
        <div>
          <h3 className="m-0 text-base font-semibold text-gray-900">
            PhonicsAnalyser Pipeline Architecture (Individual Sounds vs. Words)
          </h3>
          <p className="m-0 mt-1 text-sm text-gray-600">
            Inside PhonicsAnalyser, individual letter/phoneme scoring and word scoring are isolated into two separate
            pipelines that share one loaded Wav2Vec2 model in memory.
          </p>
        </div>

        {/* Visual architecture cards */}
        <div className="flex flex-col items-center gap-2">
          <div className="w-full max-w-xl rounded-md border border-gray-300 bg-gray-100 px-4 py-2.5 text-center">
            <div className="text-sm font-bold text-gray-900">Shared Core (loaded once in RAM)</div>
            <div className="text-xs text-gray-700 mt-0.5">
              <code className={codeCls}>scorer.py</code> · Wav2Vec2 runner · Viterbi CTC forced alignment · GOP math ·{" "}
              <code className={codeCls}>audio.py</code> (16 kHz load &amp; trim)
            </div>
          </div>
          <div className="text-xs font-semibold text-gray-500">↙ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ↘</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
            <div className="rounded-md border border-amber-300 bg-amber-50/70 p-3">
              <div className="text-sm font-bold text-amber-900">Pipeline A — Individual Sounds</div>
              <div className="text-xs text-amber-800 mb-1.5">
                <code className={codeCls}>sound_scorer.py</code> · <code className={codeCls}>phonics_metrics.py</code>{" "}
                · <code className={codeCls}>voiceless_scorer.py</code>
              </div>
              <ul className="m-0 pl-4 list-disc text-xs text-gray-700 flex flex-col gap-0.5 leading-relaxed">
                <li>Single IPA phonemes (<span className="font-semibold text-red-700">iː, ʃ, θ, ð, z</span>)</li>
                <li>Isolated Phonics letters &amp; air-only voiceless bursts (local test bench / API)</li>
                <li>Isolated-consonant silence padding (500 ms)</li>
                <li>Ready for future isolated-vowel formant/duration checks without touching word scoring</li>
              </ul>
            </div>
            <div className="rounded-md border border-indigo-300 bg-indigo-50/70 p-3">
              <div className="text-sm font-bold text-indigo-900">
                Pipeline B — Words &amp; Multi-Phoneme IPA Items (100% Speaker-Independent)
              </div>
              <div className="text-xs text-indigo-800 mb-1.5">
                <code className={codeCls}>word_scorer.py</code> · <code className={codeCls}>word_drill_scorer.py</code>{" "}
                · <code className={codeCls}>question_scorer.py</code> · <code className={codeCls}>ending_voicing.py</code>
              </div>
              <ul className="m-0 pl-4 list-disc text-xs text-gray-700 flex flex-col gap-0.5 leading-relaxed">
                <li><b>All live Phonics drills &amp; Phonics quiz questions</b> (Target phoneme required; lead-in letters practice-only)</li>
                <li><b>All multi-phoneme IPA items (2+ phonemes)</b> (<span className="font-semibold text-red-700">iːz, iːp, nˈeɪ-ʃən, wˈɑːtʃɪz</span> — no English spelling/meaning required)</li>
                <li>Zero reference <code className={codeCls}>.wav</code> clips or letter-purity imports</li>
                <li>Final/linking consonant voicing &amp; Phonics final-/z/ timing check (word stress belongs to Shadowing)</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Pipeline comparison table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse bg-white">
            <thead>
              <tr>
                <th className={thCls}>Pipeline Dimension</th>
                <th className={thCls}>Pipeline A: Individual Sounds (1 phoneme)</th>
                <th className={thCls}>Pipeline B: Words &amp; Multi-Phoneme IPA Items (2+ phonemes)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={tdFeature}>Primary modules</td>
                <td className={tdCls}>
                  <code className={codeCls}>sound_scorer.py</code>, <code className={codeCls}>phonics_metrics.py</code>,{" "}
                  <code className={codeCls}>voiceless_scorer.py</code>
                </td>
                <td className={tdCls}>
                  <code className={codeCls}>word_scorer.py</code>, <code className={codeCls}>word_drill_scorer.py</code>,{" "}
                  <code className={codeCls}>question_scorer.py</code>, <code className={codeCls}>ending_voicing.py</code>
                </td>
              </tr>
              <tr>
                <td className={tdFeature}>Inputs handled</td>
                <td className={tdCls}>
                  Single IPA phonemes (<span className="font-semibold text-red-700">"iː"</span>,{" "}
                  <span className="font-semibold text-red-700">"ʃ"</span>,{" "}
                  <span className="font-semibold text-red-700">"ð"</span>) and isolated Phonics letter drills (
                  <span className="font-semibold text-red-700">"z"</span>,{" "}
                  <span className="font-semibold text-red-700">"p-"</span>)
                </td>
                <td className={tdCls}>
                  English &amp; custom words (<span className="font-semibold text-red-700">"ease"</span>,{" "}
                  <span className="font-semibold text-red-700">"sờ-v"</span>), mixed chants (
                  <span className="font-semibold text-red-700">"z, z, lives"</span>,{" "}
                  <span className="font-semibold text-red-700">"s-, s-, miss"</span> — lead-ins skipped), word chains (
                  <span className="font-semibold text-red-700">"ease, ease, easy"</span>), and multi-phoneme IPA items (
                  <span className="font-semibold text-red-700">"iːz"</span>,{" "}
                  <span className="font-semibold text-red-700">"iːp"</span>,{" "}
                  <span className="font-semibold text-red-700">"nˈeɪ-ʃən"</span>)
                </td>
              </tr>
              <tr>
                <td className={tdFeature}>Used by phuyenenglish.com</td>
                <td className={tdCls}>
                  <b>IPA Training tab</b> when testing a single IPA phoneme (1 phoneme, e.g.{" "}
                  <span className="font-semibold text-red-700">"iː"</span> or{" "}
                  <span className="font-semibold text-red-700">"ð"</span>).
                </td>
                <td className={tdCls}>
                  <b>Every live Phonics drill</b>, <b>every Phonics quiz question</b>, and <b>IPA Training tab</b> for
                  all multi-phoneme IPA items (2+ phonemes).
                </td>
              </tr>
              <tr>
                <td className={tdFeature}>Reference .wav clips?</td>
                <td className={tdCls}>
                  <b>Single IPA phonemes: Never.</b>
                  <br />
                  <b>Phonics letters (test bench only):</b> Uses local <code className={codeCls}>letters/voiced/</code>{" "}
                  &amp; <code className={codeCls}>letters/voiceless/</code> calibration.
                </td>
                <td className={tdCls}>
                  <b>Never</b> (strictly enforced by import-boundary tests — zero reference-clip imports).
                </td>
              </tr>
              <tr>
                <td className={tdFeature}>Key acoustic checks</td>
                <td className={tdCls}>
                  Isolated-consonant 500 ms context padding; Phonics letter crispness / “bờ” tail &amp; air-only puff
                  checks (for Phonics letters); pure GOP for single IPA sounds.
                </td>
                <td className={tdCls}>
                  Per-phoneme GOP, final/linking consonant devoicing (80–450 Hz vocal-cord voicing), and Phonics
                  final-/z/ voice-vs-hiss timing check (<code className={codeCls}>ending_voicing.py</code>). Word
                  stress/melody is handled by Shadowing.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
