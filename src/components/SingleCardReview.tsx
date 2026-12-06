import { useState } from 'react';
import WordAudioControls from './shared/WordAudioControls';
import { RATINGS, submitRating } from './shared/selfRatings';

export interface ReviewCard {
  id: number;
  text: string;            // front (the word)
  definition: string;      // back (revealed after recall)
  part_of_speech?: string; // e.g. "verb", "noun"
}


// Review one card right away (shown the first time a student clicks a marked word: it was just
// added to their review). Reveals the definition on demand and records the student's self-rating
// as an SM-2 grade (POST /api/cards/<id>/review/), then closes. Closing without rating records
// nothing: the card's first review stays as add_sense_card_to_review scheduled it.
export default function SingleCardReview({
  card,
  autoPlay,
  audioMissing,
  surfaceWord,
  onClose,
}: {
  card: ReviewCard;
  autoPlay: boolean; // autoplay the pronunciation only when the lemma differs from the surface form
  audioMissing?: boolean; // the surface word had no audio file — show a warning
  surfaceWord?: string;   // the exact word clicked in the text (for the "no audio" warning)
  onClose: () => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleRate = async (quality: number) => {
    if (submitting) return;
    setSubmitting(true);
    await submitRating(card.id, quality);
    setSubmitting(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div
        className="bg-white rounded-xl shadow-xl w-[28rem] max-w-[95vw] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-3">
          <h2 className="text-lg font-bold text-gray-800">SingleCardReview: Do you know this word?</h2>
          <button onClick={onClose} aria-label="Close" className="text-gray-500 hover:text-gray-800">✕</button>
        </div>

        {/* Front: the word (with its part of speech) */}
        <div className="w-full min-h-16 flex items-center justify-center gap-2 bg-white border-2 border-gray-300 rounded-xl shadow p-3 mb-4">
          <span className="text-xl font-bold text-gray-800">{card.text}</span>
          {card.part_of_speech && (
            <span className="italic text-sm text-indigo-600">{card.part_of_speech}</span>
          )}
        </div>

        {/* Pronunciation audio — autoplays when the card opens. */}
        <WordAudioControls key={card.id} text={card.text} autoPlay={autoPlay} className="w-full mb-4" />

        {audioMissing && (
          <p className="mb-4 text-center text-sm text-amber-700">
            🔇 There's no audio for the word "{surfaceWord}". Ask your teacher to create the audio.
          </p>
        )}

        {!revealed ? (
          <div className="flex justify-center">
            <button
              onClick={() => setRevealed(true)}
              className="px-6 py-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-medium"
            >
              Show definition
            </button>
          </div>
        ) : (
          <>
            {/* Back: the definition */}
            <div className="w-full bg-gray-50 border-2 border-gray-200 rounded-xl p-5 mb-5 text-center">
              <span className="text-lg text-gray-800">{card.definition}</span>
            </div>

            {/* Self-rating */}
            <p className="text-sm text-gray-500 mb-2">How well did you know it?</p>
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
              {RATINGS.map((r) => (
                <button
                  key={r.quality}
                  disabled={submitting}
                  onClick={() => handleRate(r.quality)}
                  className={`px-4 py-3 rounded-lg text-white font-medium disabled:opacity-50 ${r.className}`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </>
        )}

        {/* This panel only appears the first time a word is clicked — i.e. it was just added. */}
        <p className="mt-4 text-center text-sm text-green-700">
          ✓ This word has been added to your review list.
        </p>
      </div>
    </div>
  );
}
