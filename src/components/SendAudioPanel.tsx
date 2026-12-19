import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import api from "../api";
import { PlayButton } from "./shadowing/PlayButton";

// The teacher's "Send Audio to Students" section of the Control Panel: pick an audio, listen to it,
// then send it. Students get just that audio in Playground, with a play button (no text, no
// recording, no scoring). The audio comes from one of:
//  - Generate: an ElevenLabs voice, made with Django's /english/audios/ (kept in the audio library
//    as a not-kept audio, so it has a public link; Django deletes such audios after a day);
//  - Library: a kept audio from the audio library (/english/audios/), with its public link;
//  - Phonics: a recording from the phonics library in S3 (/english/audios/phonics/), with a link
//    that works for an hour.
// The link is sent as a "live_audio" message over the WebSocket, like a YouTube link.

type Source = "generate" | "library" | "phonics";
type PhonicsFolder = "letters" | "words";

interface ElevenVoice { name: string; description: string }
interface LibraryAudio { id: number; url: string; text: string; voice: string; provider: string }
interface PhonicsFile { key: string; name: string; group: string; url: string }

// The audio picked to send: its link, and how the teacher sees it (never shown to students).
interface Picked { url: string; label: string }

const SOURCES: [Source, string][] = [
    ["generate", "Generate a voice (ElevenLabs)"],
    ["library", "From the audio library"],
    ["phonics", "From the phonics library"],
];

interface Props {
    websocketRef: React.RefObject<WebSocket | null>;
    name: string;              // the teacher, sent as the message's user_name
    groupKey?: string;         // the group this panel sends to (undefined: everybody)
    blocked: boolean;          // a live quiz is on: nothing can be sent
}

const errorText = (err: unknown, fallback: string) =>
    (err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? fallback;

export default function SendAudioPanel({ websocketRef, name, groupKey, blocked }: Props) {
    const [source, setSource] = useState<Source>("generate");
    const [picked, setPicked] = useState<Picked | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Generate
    const [voices, setVoices] = useState<ElevenVoice[]>([]);
    const [voice, setVoice] = useState("");
    const [text, setText] = useState("");
    const [generating, setGenerating] = useState(false);

    // Library
    const [query, setQuery] = useState("");
    const [library, setLibrary] = useState<LibraryAudio[] | null>(null);
    const [searching, setSearching] = useState(false);

    // Phonics
    const [folder, setFolder] = useState<PhonicsFolder>("letters");
    const [phonics, setPhonics] = useState<Record<PhonicsFolder, PhonicsFile[] | undefined>>({ letters: undefined, words: undefined });
    const [loadingPhonics, setLoadingPhonics] = useState(false);

    useEffect(() => {
        api.get("/api/eleven_lab_voices/")
            .then((res) => {
                const list: ElevenVoice[] = res.data.voices ?? [];
                setVoices(list);
                setVoice((v) => v || list[0]?.name || "");
            })
            .catch(() => setError("Couldn't load the ElevenLabs voices."));
    }, []);

    // The phonics files of a folder, fetched the first time it's opened.
    useEffect(() => {
        if (source !== "phonics" || phonics[folder]) return;
        let live = true;
        setLoadingPhonics(true);
        api.get("/english/audios/phonics/", { params: { folder } })
            .then((res) => { if (live) setPhonics((all) => ({ ...all, [folder]: res.data as PhonicsFile[] })); })
            .catch((err) => { if (live) setError(errorText(err, "Couldn't get the phonics recordings.")); })
            .finally(() => { if (live) setLoadingPhonics(false); });
        return () => { live = false; };
    }, [source, folder, phonics]);

    const choose = (next: Source) => {
        setSource(next);
        setPicked(null);
        setError(null);
    };

    const generate = async () => {
        if (!text.trim() || !voice) return;
        setGenerating(true);
        setError(null);
        try {
            const res = await api.post("/english/audios/", { text: text.trim(), provider: "elevenlabs", voice, made_for: "question" });
            setPicked({ url: res.data.url, label: `"${res.data.text}" (ElevenLabs ${voice})` });
        } catch (err) {
            setError(errorText(err, "Generating the voice failed."));
        } finally {
            setGenerating(false);
        }
    };

    const search = async () => {
        setSearching(true);
        setError(null);
        try {
            const res = await api.get("/english/audios/", { params: { q: query.trim() } });
            setLibrary(res.data as LibraryAudio[]);
        } catch (err) {
            setError(errorText(err, "Searching the audio library failed."));
        } finally {
            setSearching(false);
        }
    };

    const send = () => {
        if (!picked) return;
        if (blocked) {
            alert("Cannot send audio while a live quiz is in progress.");
            return;
        }
        if (!websocketRef.current) {
            alert("WebSocket is not connected.");
            return;
        }
        websocketRef.current.send(JSON.stringify({
            message_type: "live_audio",
            content: picked.url,   // students play this link; nothing else is sent
            target_group: groupKey,
            user_name: name,       // identify sender, which is teacher
        }));
        toast.success("Audio sent!", { position: "top-right", autoClose: 2000, hideProgressBar: true });
    };

    const pickButton = (url: string, label: string) => {
        const isPicked = picked?.url === url;
        return (
            <button
                onClick={() => setPicked({ url, label })}
                className={`px-2 py-0.5 rounded-md text-sm ${isPicked ? "bg-green-600 text-white" : "bg-gray-300 hover:bg-gray-400"}`}
            >
                {isPicked ? "Picked" : "Pick"}
            </button>
        );
    };

    const phonicsFiles = phonics[folder];

    return (
        <div className="mt-10 bg-gray-200 p-3 rounded-md">
            <h3 className="text-lg font-bold mb-2">Send Audio to Students</h3>
            <p className="text-sm text-gray-700 mb-2">
                Students get only the audio, with a play button: no text, no recording.
            </p>

            <div className="flex flex-wrap gap-4 mb-3">
                {SOURCES.map(([value, label]) => (
                    <label key={value} className="flex items-center gap-1 cursor-pointer">
                        <input type="radio" name={`audio-source-${groupKey ?? "all"}`} checked={source === value} onChange={() => choose(value)} />
                        {label}
                    </label>
                ))}
            </div>

            {source === "generate" && (
                <div className="flex flex-wrap items-center gap-2">
                    <input
                        className="bg-blue-200 text-black p-2 rounded-md w-96"
                        placeholder="What the voice says"
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                    />
                    <select className="bg-white p-2 rounded-md" value={voice} onChange={(e) => setVoice(e.target.value)} disabled={voices.length === 0}>
                        {voices.map((v) => <option key={v.name} value={v.name}>{v.name} – {v.description}</option>)}
                    </select>
                    <button
                        onClick={generate}
                        disabled={!text.trim() || !voice || generating}
                        className="text-white bg-blue-600 p-2 rounded-md hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {generating ? "Generating…" : "Generate"}
                    </button>
                </div>
            )}

            {source === "library" && (
                <div>
                    <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}>
                        <input
                            className="bg-blue-200 text-black p-2 rounded-md w-96"
                            placeholder="Words in the audio (empty: the newest)"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                        />
                        <button type="submit" disabled={searching} className="text-white bg-blue-600 p-2 rounded-md hover:bg-blue-800 disabled:opacity-50">
                            {searching ? "Searching…" : "Search"}
                        </button>
                    </form>
                    {library && library.length === 0 && <p className="mt-2 text-sm text-gray-700">No audio found.</p>}
                    {library && library.length > 0 && (
                        <ul className="mt-2 max-h-64 overflow-y-auto bg-white rounded-md divide-y">
                            {library.map((a) => (
                                <li key={a.id} className="flex items-center gap-2 px-2 py-1">
                                    <PlayButton src={a.url} label={`Play "${a.text}"`} />
                                    <span className="flex-1 text-sm">{a.text} <span className="text-gray-500">({a.voice})</span></span>
                                    {pickButton(a.url, `"${a.text}" (library)`)}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}

            {source === "phonics" && (
                <div>
                    <div className="flex items-center gap-4">
                        {(["letters", "words"] as PhonicsFolder[]).map((f) => (
                            <label key={f} className="flex items-center gap-1 cursor-pointer">
                                <input type="radio" name={`phonics-folder-${groupKey ?? "all"}`} checked={folder === f} onChange={() => setFolder(f)} />
                                {f === "letters" ? "Letters" : "Words"}
                            </label>
                        ))}
                    </div>
                    {loadingPhonics && !phonicsFiles && <p className="mt-2 text-sm text-gray-700">Loading…</p>}
                    {phonicsFiles && (
                        <ul className="mt-2 max-h-64 overflow-y-auto bg-white rounded-md divide-y">
                            {phonicsFiles.map((p) => (
                                <li key={p.key} className="flex items-center gap-2 px-2 py-1">
                                    <PlayButton src={p.url} label={`Play ${p.name}`} />
                                    <span className="flex-1 text-sm">{p.name} {p.group && <span className="text-gray-500">({p.group})</span>}</span>
                                    {pickButton(p.url, `${p.name}${p.group ? ` (${p.group})` : ""} (phonics)`)}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}

            {error && <p className="mt-2 text-sm text-red-700" role="alert">{error}</p>}

            {picked && (
                <div className="mt-3 flex flex-wrap items-center gap-2 bg-white rounded-md p-2">
                    <PlayButton src={picked.url} label="Play the picked audio" />
                    <span className="flex-1 text-sm">To send: {picked.label}</span>
                    <button
                        onClick={send}
                        disabled={blocked}
                        className="text-white bg-blue-600 p-2 rounded-md hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        Send Audio
                    </button>
                </div>
            )}
            {blocked && (
                <span className="text-sm text-red-700">Cannot send audio while a live quiz is in progress.</span>
            )}
        </div>
    );
}
