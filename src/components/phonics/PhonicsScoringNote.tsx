// The live Phonics tab's note on how a take is scored (PhonicsAnalyser):
// every live Phonics drill requires a Target sound and runs the speaker-independent Word Pipeline.
export default function PhonicsScoringNote() {
  return (
    <details open className="text-sm text-gray-600 leading-relaxed">
      <summary className="cursor-pointer font-semibold text-gray-800">How the app scores a take</summary>
      <div className="mt-1 flex flex-col gap-1.5">
        <p className="m-0">
          <b>The audio students listen to is only for imitating, never for scoring.</b> Every live Phonics drill
          requires a <b>Target phoneme</b> (just like Phonics quiz questions) and runs exclusively through{" "}
          PhonicsAnalyser's <b>Word Pipeline</b> (100% speaker-independent — isolated from letter scoring, and never
          comparing a student's recording with any reference clip). For example, for{" "}
          <span className="font-semibold text-red-700">"z, z, lives"</span> with target{" "}
          <code className="font-semibold text-gray-800">/z/</code>:
        </p>
        <ol className="m-0 pl-5 list-decimal flex flex-col gap-1">
          <li>
            <b>Expected sounds.</b> Each word is converted to IPA symbols (text, not audio): custom entries in{" "}
            PhonicsAnalyser's <code className="font-semibold text-gray-800">custom_phonemes.json</code> are checked
            first, otherwise <b>espeak</b> (<code className="font-semibold text-gray-800">espeak-ng</code>) uses its own
            built-in dictionary: <span className="font-semibold text-red-700">"lives"</span> →{" "}
            <code className="font-semibold text-gray-800">/l aɪ v z/</code>. Lead-in letters like{" "}
            <code className="font-semibold text-gray-800">z</code> or{" "}
            <code className="font-semibold text-gray-800">s-</code> are practice only and are never scored.
          </li>
          <li>
            <b>One piece per item.</b> The recording is split at the pauses:{" "}
            <code className="font-semibold text-gray-800">z | z | lives</code>. That's why students should pause briefly
            between items.
          </li>
          <li>
            <b>Listening.</b> A speech model, <b>wav2vec2</b> (
            <code className="font-semibold text-gray-800">facebook/wav2vec2-lv-60-espeak-cv-ft</code>), listens to each
            word in the <b>student's recording</b> (not to espeak, which produces no audio here) and estimates, every
            20 ms (1/50 s), how likely each IPA sound is. It also writes out <b>its own IPA string</b> of what it heard
            (e.g. <code className="font-semibold text-gray-800">/l ɪ v s/</code> for{" "}
            <span className="font-semibold text-red-700">"livess"</span>), which is saved with each checked take of a
            Phonics quiz question so the teacher can compare it with what they hear.
          </li>
          <li>
            <b>Forced alignment.</b> The expected sounds are lined up with the recording in order to build a timeline,
            e.g. <code className="font-semibold text-gray-800">l</code> 0.00–0.08 s,{" "}
            <code className="font-semibold text-gray-800">aɪ</code> 0.08–0.30 s,{" "}
            <code className="font-semibold text-gray-800">v</code> 0.30–0.38 s,{" "}
            <code className="font-semibold text-gray-800">z</code> 0.38–0.60 s.
          </li>
          <li>
            <b>Judging the target phoneme.</b> At <code className="font-semibold text-gray-800">/z/</code>'s place on the
            timeline, the app checks how confident the model is in <code className="font-semibold text-gray-800">/z/</code>{" "}
            versus <code className="font-semibold text-gray-800">/s/</code> (backed up by its heard IPA string):{" "}
            <code className="font-semibold text-gray-800">/z/</code> passes;{" "}
            <code className="font-semibold text-gray-800">/s/</code> (“livess”) or nothing (“live”) fails. For a final{" "}
            <code className="font-semibold text-gray-800">/z/</code>, whenever the model doesn't clearly pass it (and a
            final hiss is present), a direct acoustic timing check decides by comparing how long the voice lasts before
            the hiss against the hiss itself; for a middle/linking{" "}
            <code className="font-semibold text-gray-800">/z/</code> (like “easy”), vocal-cord vibration during the{" "}
            <code className="font-semibold text-gray-800">/z/</code> is checked instead. Vowels and other sounds aren't
            graded individually as long as the word is still recognizable — so espeak's{" "}
            <code className="font-semibold text-gray-800">aɪ</code> (“nine lives”) usually doesn't penalize “she
            lives” with <code className="font-semibold text-gray-800">ɪ</code>.
          </li>
        </ol>
        <p className="m-0">
          <b>In short:</b> <code className="font-semibold text-gray-800">espeak-ng</code> (or{" "}
          <code className="font-semibold text-gray-800">custom_phonemes.json</code>) supplies the expected IPA;{" "}
          <b>wav2vec2</b> supplies per-frame sound confidence plus a second-opinion IPA string; and for a final{" "}
          <code className="font-semibold text-gray-800">/z/</code>, a direct voice-vs-hiss measurement of the{" "}
          <b>recording's audio</b> settles borderline cases.
        </p>
        <p className="m-0">
          <b>Dictionary:</b> Phonics uses <code className="font-semibold text-gray-800">custom_phonemes.json</code> and{" "}
          <b>espeak's built-in dictionary only</b>. The CMU Pronouncing Dictionary is what Shadowing and Speaking use,
          not Phonics.
        </p>
      </div>
    </details>
  );
}
