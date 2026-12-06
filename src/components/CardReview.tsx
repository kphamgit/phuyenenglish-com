import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import api from '../api';
import WordAudioControls from './shared/WordAudioControls';
import { RATINGS, submitRating } from './shared/selfRatings';

interface DueCard {
  id: number;
  text: string;            // front (the word)
  definition: string;      // back (revealed after recall)
  part_of_speech?: string; // e.g. "verb", "noun"
}

interface CardReviewProps {
  onComplete: () => void;
}

// Vocabulary review, self-assessed: for each due card, the word and its pronunciation; the
// student tries to recall the meaning, clicks "Show definition", then rates how well they knew it.
// The rating is the SM-2 grade (POST /api/cards/<id>/review/; below 4 the card comes back
// tomorrow).
export default function CardReview({ onComplete }: CardReviewProps) {
  const [cards, setCards] = useState<DueCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);   // definition shown, rating buttons available
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.get('/api/cards/due/')
      .then((res) => {
        setCards(res.data.due_cards ?? []);
        setLoading(false);
        // With no due cards we keep the view mounted to show a "nothing due" message.
      })
      .catch((err) => {
        console.error('Error fetching due cards:', err);
        setLoading(false);
      });
  }, []);

  // The student rated their recall: record the SM-2 grade and move on.
  const handleRate = async (quality: number) => {
    if (submitting) return;
    setSubmitting(true);
    await submitRating(cards[index].id, quality);
    setSubmitting(false);
    if (index + 1 >= cards.length) {
      onComplete();
    } else {
      setRevealed(false);
      setIndex((i) => i + 1);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-amber-600 border-t-transparent"></div>
        <p className="mt-4 text-amber-800 font-medium">Loading cards...</p>
      </div>
    );
  }

  if (cards.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-64 p-6">
        <p className="text-lg text-gray-700">🎉 No vocabulary due for review right now.</p>
        <button
          onClick={onComplete}
          className="mt-6 px-6 py-2 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-medium"
        >
          Close
        </button>
      </div>
    );
  }

  const card = cards[index];

  return (
    <div className="flex flex-col items-center w-full max-w-2xl mx-auto p-6">
      <div className="w-full flex justify-between items-center mb-4">
        <h2 className="text-xl font-bold text-gray-800">CardReview: Do you know this word?</h2>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-500">{index + 1} / {cards.length}</span>
          {/* Stops the review here: the cards not rated yet stay due for next time. */}
          <button
            onClick={onComplete}
            aria-label="Close"
            title="Close the review"
            className="text-2xl leading-none text-gray-500 hover:text-gray-800"
          >
            ✕
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={card.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.4 } }}
          exit={{ opacity: 0, transition: { duration: 0.2 } }}
          className="w-full flex flex-col items-center"
        >
          {/* Front: the word (with its part of speech) */}
          <div className="w-full min-h-16 flex items-center justify-center gap-2 bg-white border-2 border-gray-300 rounded-xl shadow-lg p-3 mb-3">
            <span className="text-xl font-bold text-gray-800">{card.text}</span>
            {card.part_of_speech && (
              <span className="italic text-sm text-indigo-600">{card.part_of_speech}</span>
            )}
          </div>

          {/* Pronunciation audio — autoplays when each card is shown (key remounts it per card). */}
          <WordAudioControls key={card.id} text={card.text} autoPlay className="w-full mb-3" />

          {!revealed ? (
            // Recall step: hide the definition until the student commits to remembering (or not).
            <button
              onClick={() => setRevealed(true)}
              className="px-6 py-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-medium"
            >
              Show definition
            </button>
          ) : (
            <>
              {/* Back: the definition */}
              <div className="w-full bg-gray-50 border-2 border-gray-200 rounded-xl p-5 mb-5 text-center">
                <span className="text-lg text-gray-800">{card.definition}</span>
              </div>

              {/* Self-rating: how well did you recall it? */}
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
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
