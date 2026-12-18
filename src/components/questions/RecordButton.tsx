import { FaMicrophone, FaStop } from 'react-icons/fa';

// One round button that starts and stops a recording (Phonics and Shadowing questions): a microphone
// to start (or record again), a stop square while recording.
interface Props {
  recording: boolean;
  canStart: boolean;   // false while something else is going on (playing, preparing, checking)
  hasTake: boolean;    // there's a recording already: starting again replaces it
  onStart: () => void;
  onStop: () => void;
}

export default function RecordButton({ recording, canStart, hasTake, onStart, onStop }: Props) {
  const label = recording ? 'Stop recording' : hasTake ? 'Record again' : 'Record';
  return (
    <button
      type="button"
      onClick={recording ? onStop : onStart}
      disabled={!recording && !canStart}
      title={label}
      aria-label={label}
      className={`flex h-14 w-14 items-center justify-center rounded-full text-white text-2xl shadow disabled:opacity-50 ${
        recording ? 'bg-gray-700 hover:bg-gray-800' : 'bg-red-600 hover:bg-red-700'
      }`}
    >
      {recording ? <FaStop /> : <FaMicrophone />}
    </button>
  );
}
