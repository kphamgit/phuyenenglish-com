// The live Phonics tab's note on how a take is scored (PhonicsAnalyser): the audio is only for imitating;
// expected sounds come from espeak, and wav2vec2 with forced alignment finds and judges them.
export default function PhonicsScoringNote() {
  return (
    <details open className="text-sm text-gray-600 leading-relaxed">
      <summary className="cursor-pointer font-semibold text-gray-800">How the app scores a take</summary>
      <div className="mt-1 flex flex-col gap-1">
      <p className="m-0"><b>The audio the students listen to is only for imitating, not for scoring.</b> The app never
        compares a student's recording with it. Instead, it works out what each word should sound like and listens for
        those sounds. For example, for <span className="font-semibold text-red-700">"z, z, lives"</span>:</p>
      <ol className="m-0 pl-5 list-decimal flex flex-col gap-1">
        <li>
          <b>Expected sounds.</b> Each word is written out as its sounds, in IPA symbols (text, not audio), with <b>espeak</b> (espeak-ng), using only espeak's own
          built-in pronunciation dictionary: <span className="font-semibold text-red-700">"lives"</span> → <code className="font-semibold text-gray-800">/l aɪ v z/</code>. Letters such as{" "}
          <code className="font-semibold text-gray-800">z</code> use the app's own list of letter sounds (and aren't scored). A word espeak gets wrong can be given
          its own sounds in PhonicsAnalyser's custom_phonemes.json.
        </li>
        <li>
          <b>One piece per item.</b> The recording is cut at the pauses: <code className="font-semibold text-gray-800">z | z | lives</code>. That's why
          students should pause between the items.
        </li>
        <li>
          <b>Listening.</b> A speech model, <b>wav2vec2</b> (<code className="font-semibold text-gray-800">facebook/wav2vec2-lv-60-espeak-cv-ft</code>), listens
          to each piece of the <b>student's recording</b> (not to espeak, which makes no audio here) and estimates,
          for every fiftieth of a second, how likely each IPA sound is. It uses the same IPA symbols as espeak.
          From these it also writes out <b>its own IPA string</b> of what it heard, e.g. /l ɪ v s/ for a student who
          says <span className="font-semibold text-red-700">"livess"</span>. It's saved with each checked take of a Phonics question, so the teacher can compare it with what they hear.
        </li>
        <li>
          <b>Forced alignment.</b> The expected sounds are lined up with the recording, in order, which gives a timeline,
          e.g. <code className="font-semibold text-gray-800">l</code> 0.00–0.08 s, <code className="font-semibold text-gray-800">aɪ</code> 0.08–0.30 s, <code className="font-semibold text-gray-800">v</code> 0.30–0.38 s,{" "}
          <code className="font-semibold text-gray-800">z</code> 0.38–0.60 s.
        </li>
        <li>
          <b>Judging the target sound.</b> At the /z/'s place on the timeline the model's answer decides: /z/ passes,
          /s/ (“livess”) or nothing (“live”) fails. When it isn't sure about a final /z/, a timing check decides: how long
          the voice lasts before the final hiss compared with the hiss. Vowels and the other sounds aren't judged, so the
          dictionary's <code className="font-semibold text-gray-800">aɪ</code> (as in “nine lives”) doesn't matter when a student says “she lives” with{" "}
          <code className="font-semibold text-gray-800">ɪ</code>.
        </li>
      </ol>
      <p className="m-0">
        <b>In short:</b> espeak's IPA says what <i>should</i> be there; the model's probabilities, backed up by its
        own IPA string, say what <i>was</i> there; and for a final /z/ a direct measurement of the <b>recording's audio</b>
        settles the unsure cases. The two IPA strings aren't simply compared letter by letter: at the /z/'s place on the timeline the
        app looks at how sure the model is (say 85% /z/, 10% /s/, 5% nothing), which shows even when /z/ was a
        close second. The model's own IPA string is a second opinion: a sound missing or different in it supports a
        “dropped” or “sounded like /s/” verdict. The timing check uses no IPA at all: it measures how long the voice
        lasts before the final hiss compared with the hiss.
      </p>
      <p className="m-0">
        <b>Dictionary: Phonics uses only espeak's own built-in dictionary. The CMU Pronouncing Dictionary is what
        Shadowing and Speaking use, not Phonics.</b>
      </p>
      </div>
    </details>
  );
}
