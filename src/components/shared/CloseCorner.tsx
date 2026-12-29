// The "×" in a card's top-right corner (the card needs `relative`), as on the Pending Assignments
// modal. Used by the Playground activities (Shadowing, Speaking, Phonics, Slow Speaking, IPA
// Training, Pronunciation) so the student can close one when they want to.
export default function CloseCorner({ onClose, label = "Close" }: { onClose: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label={label}
      title={label}
      className="absolute top-2 right-2 w-8 h-8 flex items-center justify-center rounded-full text-2xl leading-none text-gray-500 hover:bg-gray-200 hover:text-gray-800"
    >
      ×
    </button>
  );
}
