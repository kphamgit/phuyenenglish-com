import { useEffect, useState } from "react";
import api from "../api";
import { useWebSocket } from "./context/WebSocketContext";
import type { WebSocketMessageProps } from "./shared/types";
import { PlayButton } from "./shadowing/PlayButton";

// The teacher's Playground tab: the recordings students send from their Playground's microphone
// ("playground_voice" messages, from Django's /api/playground/voice/), newest first, each with the
// student's name, the time and a play button. Kept mounted while another tab is open, so none is
// missed; onNew tells HomeTeacher how many arrived, for the tab's badge. Kept in this browser tab
// (sessionStorage) so a reload doesn't lose them; their links work for 12 hours. Checked recordings
// can be deleted from S3 (/api/playground/voice/delete/); Django deletes them all after 30 days anyway.

// key: the S3 key, which only recordings sent since deleting was added have.
export interface PlaygroundVoice { id: string; userName: string; url: string; key?: string; sentAt: string }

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
    const [checked, setChecked] = useState<Set<string>>(() => new Set());
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const checkedVoices = voices.filter((v) => checked.has(v.id));
    const allChecked = voices.length > 0 && checkedVoices.length === voices.length;

    const toggle = (id: string) => setChecked((now) => {
        const next = new Set(now);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });

    const deleteChecked = async () => {
        if (checkedVoices.length === 0) return;
        if (!window.confirm(`Delete ${checkedVoices.length} recording(s)? This can't be undone.`)) return;
        setDeleting(true);
        setDeleteError(null);
        try {
            const keys = checkedVoices.flatMap((v) => (v.key ? [v.key] : []));
            if (keys.length > 0) await api.post("/api/playground/voice/delete/", { keys });
            const gone = new Set(checkedVoices.map((v) => v.id));
            setVoices((all) => all.filter((v) => !gone.has(v.id)));
            setChecked(new Set());
        } catch (err) {
            const data = (err as { response?: { data?: { error?: string } } })?.response?.data;
            setDeleteError(data?.error ?? "Deleting failed. Try again.");
        } finally {
            setDeleting(false);
        }
    };

    useEffect(() => {
        const handle = (data: WebSocketMessageProps) => {
            if (data.message_type !== "playground_voice") return;
            const { url, key, sent_at } = (data.content ?? {}) as { url?: string; key?: string; sent_at?: string };
            if (!url) return;
            const sentAt = sent_at ?? new Date().toISOString();
            setVoices((all) => [{ id: `${data.user_name}-${sentAt}`, userName: data.user_name, url, key, sentAt }, ...all].slice(0, MAX_KEPT));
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
                    <div className="flex items-center gap-2">
                        <button
                            onClick={deleteChecked}
                            disabled={checkedVoices.length === 0 || deleting}
                            className="px-3 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-sm disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            {deleting ? "Deleting…" : `Delete Checked${checkedVoices.length ? ` (${checkedVoices.length})` : ""}`}
                        </button>
                        <button onClick={() => { setVoices([]); setChecked(new Set()); }} className="px-3 py-1 rounded-md bg-gray-300 hover:bg-gray-400 text-sm">
                            Clear list
                        </button>
                    </div>
                )}
            </div>
            <p className="mt-1 text-sm text-cyan-900">
                Students' recordings are saved in: <code className="bg-white/70 px-1 rounded">audios/playground_voices/&lt;student username&gt;/&lt;date-time&gt;.wav</code> and will be deleted in 30 days.
            </p>
            {deleteError && <p className="mt-2 text-sm text-red-700">{deleteError}</p>}
            {voices.length === 0 ? (
                <p className="mt-2 text-gray-700">When students record their voice in their Playground, it appears here.</p>
            ) : (
                <ul className="mt-3 bg-white rounded-md divide-y">
                    <li className="flex items-center gap-3 px-3 py-2 text-sm text-gray-700">
                        <input
                            type="checkbox"
                            checked={allChecked}
                            onChange={() => setChecked(allChecked ? new Set() : new Set(voices.map((v) => v.id)))}
                            aria-label="Check all recordings"
                            className="w-4 h-4"
                        />
                        Check all
                    </li>
                    {voices.map((v) => (
                        <li key={v.id} className="flex items-center gap-3 px-3 py-2">
                            <input
                                type="checkbox"
                                checked={checked.has(v.id)}
                                onChange={() => toggle(v.id)}
                                aria-label={`Check ${v.userName}'s recording`}
                                className="w-4 h-4"
                            />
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
