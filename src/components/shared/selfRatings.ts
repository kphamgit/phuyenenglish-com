import api from '../../api';

// The self-rating buttons of the vocabulary review (CardReview) and the new-word pop-up
// (SingleCardReview) → SM-2 quality. apply_sm2 treats quality < 4 as a lapse (the card comes back
// tomorrow); Django accepts only these four (SELF_RATING_QUALITIES in api/views.py).
export const RATINGS: { label: string; quality: number; className: string }[] = [
  { label: 'I know it very well', quality: 5, className: 'bg-green-600 hover:bg-green-700' },
  { label: 'Knew it, but with difficulty', quality: 4, className: 'bg-blue-600 hover:bg-blue-700' },
  { label: 'I vaguely remember it', quality: 2, className: 'bg-yellow-500 hover:bg-yellow-600' },
  { label: "I don't know it at all", quality: 0, className: 'bg-red-600 hover:bg-red-700' },
];

// Records the student's rating of a card (POST /api/cards/<id>/review/, for the logged-in user).
// A failure is logged, not shown: the card simply stays due.
export async function submitRating(cardId: number, quality: number): Promise<void> {
  try {
    await api.post(`/api/cards/${cardId}/review/`, { quality });
  } catch (err) {
    console.error('Error submitting card review:', err);
  }
}
