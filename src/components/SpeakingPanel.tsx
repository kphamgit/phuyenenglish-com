import { useState } from "react";
import Shadowing from "./Shadowing";
import SlowSpeakingPanel from "./slowSpeaking/SlowSpeakingPanel";

type SpeakingSubtab = "normal" | "slow";

const SUBTABS: { value: SpeakingSubtab; label: string }[] = [
  { value: "normal", label: "Normal Speaking" },
  { value: "slow", label: "Slow Speaking" },
];

// The teacher's Speaking tab: Normal Speaking (the Shadowing exercise without listening) and Slow
// Speaking (a sentence said word by word: target word endings and no linking). Both stay mounted
// (only hidden) so a sentence, its audio and test recordings survive switching between them.
export default function SpeakingPanel() {
  const [subtab, setSubtab] = useState<SpeakingSubtab>("normal");
  return (
    <div className="flex flex-col bg-white rounded-b-md">
      <div className="flex gap-1 px-3 pt-3 border-b border-gray-300">
        {SUBTABS.map((t) => (
          <button
            key={t.value}
            onClick={() => setSubtab(t.value)}
            className={`px-4 py-1.5 rounded-t-md text-sm font-medium ${
              subtab === t.value ? "bg-teal-600 text-white" : "bg-gray-200 text-gray-700 hover:bg-gray-300"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div hidden={subtab !== "normal"}>
        <Shadowing mode="speaking" />
      </div>
      <div hidden={subtab !== "slow"}>
        <SlowSpeakingPanel />
      </div>
    </div>
  );
}
