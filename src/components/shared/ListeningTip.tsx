// The teacher's Listening Tip for the segment being watched (a video quiz); nothing when it has none.
export default function ListeningTip({ tip }: { tip?: string | null }) {
  if (!tip?.trim()) return null;
  return (
    <div className="mx-auto my-3 max-w-2xl rounded-md border-2 border-amber-400 bg-amber-50 px-3 py-1.5 text-sm text-amber-900 break-words">
      <span className="font-bold">💡 Listening Tip: </span>{tip}
    </div>
  );
}
