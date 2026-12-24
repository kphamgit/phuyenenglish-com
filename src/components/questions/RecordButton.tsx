import { FaMicrophone, FaStop } from 'react-icons/fa';

// One round button that starts and stops a recording (quiz questions, the live activities, the
// Playground microphone): a green microphone to start (or record again), a red stop square while
// recording.
interface Props {
  recording: boolean;
  canStart: boolean;   // false while something else is going on (playing, preparing, checking)
  hasTake: boolean;    // there's a recording already: starting again replaces it
  onStart: () => void;
  onStop: () => void;
  // A hint to its left while it's ready: "Click to record →" (blinking, before the first take) or
  // "Click to record again →"; and the button blinks while recording (red), so it's clear the
  // microphone is on.
  blink?: boolean;
  // The colour when ready to record (the Playground microphone keeps red).
  readyColor?: 'green' | 'red';
}

const BLINK = 'animate-[pulse_1s_cubic-bezier(0.4,0,0.6,1)_infinite] motion-reduce:animate-none';

export default function RecordButton({ recording, canStart, hasTake, onStart, onStop, blink = false, readyColor = 'green' }: Props) {
  const waiting = blink && !recording && !hasTake && canStart;
  const again = blink && !recording && hasTake && canStart;
  const label = recording ? 'Stop recording' : hasTake ? 'Record again' : 'Record';
  return (
    <>
      {waiting && <span className={`text-sm font-semibold text-green-700 ${BLINK}`}>Click to record →</span>}
      {again && <span className="text-sm font-medium text-green-700">Click to record again →</span>}
      <button
        type="button"
        onClick={recording ? onStop : onStart}
        disabled={!recording && !canStart}
        title={label}
        aria-label={label}
        className={`flex h-14 w-14 items-center justify-center rounded-full text-white text-2xl shadow disabled:opacity-50 ${
          recording || readyColor === 'red' ? 'bg-red-600 hover:bg-red-700' : 'bg-green-600 hover:bg-green-700'
        } ${blink && recording ? `${BLINK} ring-4 ring-red-300` : ''}`}
      >
        {recording ? <FaStop /> : <FaMicrophone />}
      </button>
    </>
  );
}
