import { useEffect, useState } from "react";
import api from "../api";
import RecordButton from "./questions/RecordButton";
import { PlayButton } from "./shadowing/PlayButton";
import { useRecorder } from "./shadowing/useRecorder";

// The microphone in the student's Playground: click to record, click again to stop, and the
// recording goes to the teacher's Playground tab (Django's /api/playground/voice/). Nothing is
// scored. The student can listen to what they sent.

// How sending a take went, by the take's url; a take with no status yet is being sent.
type Outcome = { url: string } & ({ kind: "sent"; at: Date } | { kind: "failed"; message: string });

export default function PlaygroundRecorder() {
    const { recording, converting, take, error, record, stop } = useRecorder();
    const [outcome, setOutcome] = useState<Outcome | null>(null);
    const status = take && !recording
        ? (outcome?.url === take.url ? outcome : { kind: "sending" as const })
        : null;

    // Each new take is sent as soon as it's ready.
    useEffect(() => {
        if (!take) return;
        let live = true;
        const form = new FormData();
        form.append("audio", take.wav, "voice.wav");
        api.post("/api/playground/voice/", form)
            .then(() => { if (live) setOutcome({ url: take.url, kind: "sent", at: new Date() }); })
            .catch((err) => {
                if (live) setOutcome({ url: take.url, kind: "failed", message: err?.response?.data?.error ?? "Sending failed. Try again." });
            });
        return () => { live = false; };
    }, [take]);

    return (
        <div className="flex flex-col items-center gap-2 my-4">
            <RecordButton
                recording={recording}
                canStart={!converting && status?.kind !== "sending"}
                hasTake={!!take}
                onStart={record}
                onStop={stop}
                readyColor="red"
            />
            <p className="text-sm text-gray-700" aria-live="polite">
                {recording ? "Recording… click the button again to stop and send it to your teacher."
                    : converting || status?.kind === "sending" ? "Sending…"
                    : status?.kind === "sent" ? `Sent to your teacher at ${status.at.toLocaleTimeString()}.`
                    : "Click the microphone to record your voice for your teacher."}
            </p>
            {status?.kind === "failed" && <p className="text-sm text-red-700" role="alert">{status.message}</p>}
            {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
            {take && status?.kind === "sent" && (
                <div className="flex items-center gap-2 text-sm text-gray-700">
                    <PlayButton src={take.url} label="Play what you sent" />
                    What you sent
                </div>
            )}
        </div>
    );
}
