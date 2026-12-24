// Under the Phonics tab's Target phoneme picker: why a word fails only for a dropped or unvoiced
// target sound, and a few tested swaps (PhonicsAnalyser's question_scorer.py, December 2026).
const word = "font-semibold text-red-700";
const ipa = "font-semibold text-gray-800";

export default function PhonicsTargetChecksNote() {
  return (
    <details className="text-sm text-gray-600 leading-relaxed">
      <summary className="cursor-pointer font-semibold text-gray-800">
        Why does a word fail only when the target phoneme is dropped or said without voice?
      </summary>
      <div className="mt-1 flex flex-col gap-1.5">
        <p className="m-0">
          <b>The target phoneme decides what is checked.</b> Only words that contain it are scored, and in each one
          the two checks look only at the target phoneme, wherever it is in the word (in{" "}
          <span className={word}>"easy"</span> with target <code className={ipa}>/z/</code>, the{" "}
          <code className={ipa}>/z/</code> in the middle). Other sounds in the word aren't judged.
        </p>
        <ul className="m-0 pl-5 list-disc flex flex-col gap-1">
          <li>
            <b>Dropped</b> is checked for any target phoneme.
          </li>
          <li>
            <b>Said without voice</b> is checked only when the target phoneme is a voiced sound with a voiceless
            partner: <code className={ipa}>/z/</code> (<code className={ipa}>/s/</code>),{" "}
            <code className={ipa}>/v/</code> (<code className={ipa}>/f/</code>),{" "}
            <code className={ipa}>/b/</code> (<code className={ipa}>/p/</code>),{" "}
            <code className={ipa}>/d/</code> (<code className={ipa}>/t/</code>),{" "}
            <code className={ipa}>/ɡ/</code> (<code className={ipa}>/k/</code>),{" "}
            <code className={ipa}>/ð/</code> (<code className={ipa}>/θ/</code>),{" "}
            <code className={ipa}>/ʒ/</code> (<code className={ipa}>/ʃ/</code>) and{" "}
            <code className={ipa}>/dʒ/</code> (<code className={ipa}>/tʃ/</code>). A voiceless target like{" "}
            <code className={ipa}>/s/</code>, <code className={ipa}>/p/</code> or <code className={ipa}>/ʃ/</code> has
            no voice to lose, so only the dropped check and the tested swaps below apply to it.
          </li>
          <li>
            With two target phonemes (<span className={word}>"bus, buzz, bus"</span>, /s/ and /z/), each word is checked
            for each target phoneme it contains.
          </li>
        </ul>
        <p className="m-0">
          <b>These are the most common mistakes at the end of a word.</b> Students leave the last sound off (
          <span className={word}>"plea-"</span> for <span className={word}>"please"</span>) or let their voice stop
          before it (<span className={word}>"pleass"</span>). The check was built to catch these two well.
        </p>
        <p className="m-0">
          <b>The app can confirm these two mistakes.</b> The speech model's guess about one short sound is often
          wrong: it sometimes hears a good final <code className={ipa}>/z/</code> as{" "}
          <code className={ipa}>/s/</code>, or a good <span className={word}>"ship"</span> as{" "}
          <span className={word}>"sip"</span>. Failing a word on that guess alone would fail good students, so the
          app only fails a word when it has more evidence:
        </p>
        <ul className="m-0 pl-5 list-disc flex flex-col gap-1">
          <li>
            <b>Dropped:</b> the model hears nothing where the sound should be, and the sound isn't anywhere else in
            what it heard for the word.
          </li>
          <li>
            <b>Without voice:</b> the app also measures the recording itself for the buzz of the vocal cords, and it
            must agree with the model.
          </li>
        </ul>
        <p className="m-0">
          <b>Other swaps fail a word only for tested pairs.</b> Nothing simple in the recording tells{" "}
          <span className={word}>"sip"</span> from <span className={word}>"ship"</span>; only the model's guess does.
          So a swap fails a word only for pairs where that guess was checked against a teacher's judgement:{" "}
          <code className={ipa}>/s/</code> for <code className={ipa}>/ʃ/</code>,{" "}
          <code className={ipa}>/z/</code> for <code className={ipa}>/s/</code>, and, still being tested,{" "}
          <code className={ipa}>/b/</code> for <code className={ipa}>/p/</code>,{" "}
          <code className={ipa}>/v/</code> for <code className={ipa}>/f/</code> and{" "}
          <code className={ipa}>/ɡ/</code> for <code className={ipa}>/k/</code>. A final{" "}
          <code className={ipa}>/s/</code> said with voice (<span className={word}>"his"</span> for{" "}
          <span className={word}>"hiss"</span>) is also measured from the recording.
        </p>
        <p className="m-0">
          <b>When the app isn't sure, the student passes.</b> A target sound that isn't clearly wrong passes as{" "}
          <b>"not very clear"</b>.
        </p>
        <p className="m-0 font-semibold text-gray-800">Two examples</p>
        <ol className="m-0 pl-5 list-decimal flex flex-col gap-1">
          <li>
            <span className={word}>"ease, ease, easy"</span>, target <code className={ipa}>/z/</code>. A student says{" "}
            <span className={word}>"eass"</span>. The model leans toward <code className={ipa}>/s/</code> and the
            recording shows the voice stopping before the hiss, so the word <b>fails</b>: said without voice.
          </li>
          <li>
            <span className={word}>"ship, ship, shop"</span>, target <code className={ipa}>/ʃ/</code>. A student says{" "}
            <span className={word}>"chip"</span>. The model hears <code className={ipa}>/tʃ/</code>, but that pair
            hasn't been tested, so the word <b>passes</b> as "not very clear", with the model's guess shown as a hint.
            Had the student said <span className={word}>"sip"</span>, it would fail: <code className={ipa}>/s/</code>{" "}
            for <code className={ipa}>/ʃ/</code> is a tested pair.
          </li>
        </ol>
      </div>
    </details>
  );
}
