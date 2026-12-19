import { useEffect, useState } from "react";
import { useWebSocket } from "./context/WebSocketContext";
import type { WebSocketMessageProps } from "./shared/types";
import { PlayButton } from "./shadowing/PlayButton";

// The teacher's Playground tab: the recordings students send from their Playground's microphone
// ("playground_voice" messages, from Django's /api/playground/voice/), newest first, each with the
// student's name, the time and a play button. Kept mounted while another tab is open, so none is
// missed; onNew tells HomeTeacher how many arrived, for the tab's badge. Kept in this browser tab
// (sessionStorage) so a reload doesn't lose them; their links work for 12 hours.

export interface PlaygroundVoice { id: string; userName: string; url: string; sentAt: string }

const STORAGE_KEY = "teacher_playground_voices";
const MAX_KEPT = 100;

function loadVoices(): PlaygroundVoice[] {
    try {
        return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]") as PlaygroundVoice[];
    } catch {
        return [];
    }
}

export default function TeacherPlayground({ onNew }: { onNew: () => void }) {
    const { eventEmitter } = useWebSocket();
    const [voices, setVoices] = useState<PlaygroundVoice[]>(loadVoices);

    useEffect(() => {
        const handle = (data: WebSocketMessageProps) => {
            if (data.message_type !== "playground_voice") return;
            const { url, sent_at } = (data.content ?? {}) as { url?: string; sent_at?: string };
            if (!url) return;
            const sentAt = sent_at ?? new Date().toISOString();
            setVoices((all) => [{ id: `${data.user_name}-${sentAt}`, userName: data.user_name, url, sentAt }, ...all].slice(0, MAX_KEPT));
            onNew();
        };
        eventEmitter?.on("message", handle);
        return () => { eventEmitter?.off("message", handle); };
    }, [eventEmitter, onNew]);

    useEffect(() => {
        try {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(voices));
        } catch {
            // Storage blocked or full: the list just won't survive a reload.
        }
    }, [voices]);

    return (
        <div className="mt-[30px] min-h-[50vh] bg-cyan-100 p-4">
            <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-cyan-900">Students' recordings</h3>
                {voices.length > 0 && (
                    <button onClick={() => setVoices([])} className="px-3 py-1 rounded-md bg-gray-300 hover:bg-gray-400 text-sm">
                        Clear list
                    </button>
                )}
            </div>
            {voices.length === 0 ? (
                <p className="mt-2 text-gray-700">When students record their voice in their Playground, it appears here.</p>
            ) : (
                <ul className="mt-3 bg-white rounded-md divide-y">
                    {voices.map((v) => (
                        <li key={v.id} className="flex items-center gap-3 px-3 py-2">
                            <PlayButton src={v.url} label={`Play ${v.userName}'s recording`} showTime />
                            <span className="font-semibold">{v.userName}</span>
                            <span className="text-sm text-gray-600">{new Date(v.sentAt).toLocaleTimeString()}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
