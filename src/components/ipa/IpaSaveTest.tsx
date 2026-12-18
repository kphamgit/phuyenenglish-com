import { useState } from "react";
import { saveIpaTest, type IpaDrillResult, type SavedIpaTest } from "./ipaClient";

// "Save this test" under a "Test it myself" result: keeps the recording and what the app said, so
// Claude can score it again later (`manage.py ipa_regression`) and show what a scorer change moved.
// For each item the teacher can say how they said it (right, or wrong on purpose): a run then also
// tells whether the app gets it right.

type Said = "right" | "wrong" | "";

export default function IpaSaveTest({ wav, target, targetSound, result }: {
  wav: Blob;
  target: string;
  targetSound: string | null;
  result: IpaDrillResult;
}) {
  const judged = result.occurrences.filter((o) => o.counts !== false);
  const [said, setSaid] = useState<Record<number, Said>>({});
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saved, setSaved] = useState<SavedIpaTest | null>(null);

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const expected = Object.entries(said)
        .filter(([, v]) => v)
        .map(([index, v]) => ({ index: Number(index), said_correctly: v === "right" }));
      const saved = await saveIpaTest({ wav, target, targetSound, result, expected, note: note.trim() });
      setSaved(saved);
      setMessage({ ok: true, text: `Saved as ${saved.key.split("/").pop()}.` });
    } catch (err) {
      const data = (err as { response?: { data?: { error?: string } } }).response?.data;
      setMessage({ ok: false, text: `Saving failed: ${data?.error ?? (err instanceof Error ? err.message : String(err))}` });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded border border-gray-300 bg-white p-3 text-sm">
      <div className="font-semibold text-gray-800">Save this test</div>
      <p className="m-0 text-gray-600">
        Keeps this recording and the app's result, so you can ask Claude to “run my IPA regression tests” after a
        change to the scoring. Optional: say how you said each item (e.g. wrong on purpose), so the run can tell
        whether the app gets it right.
      </p>
      {judged.map((o) => (
        <div key={o.index} className="flex flex-wrap items-center gap-3">
          <span className="w-32 font-mono">#{o.index} {o.target}</span>
          {(["right", "wrong", ""] as const).map((v) => (
            <label key={v || "skip"} className="flex items-center gap-1">
              <input
                type="radio"
                name={`said-${o.index}`}
                checked={(said[o.index] ?? "") === v}
                onChange={() => setSaid((s) => ({ ...s, [o.index]: v }))}
              />
              {v === "right" ? "I said it right" : v === "wrong" ? "I said it wrong" : "Don't say"}
            </label>
          ))}
        </div>
      ))}
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Note, e.g. a heavy sờ on purpose"
        maxLength={2000}
        className="border border-gray-300 rounded px-2 py-1 bg-white"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => void save()}
          disabled={saving || message?.ok === true}
          className="px-3 py-1.5 rounded text-white font-medium disabled:opacity-50 bg-emerald-600 hover:bg-emerald-700"
        >
          {saving ? "Saving…" : message?.ok ? "Saved" : "Save this test"}
        </button>
        {message && <span className={message.ok ? "text-green-700" : "text-red-700"}>{message.text}</span>}
      </div>
      {saved && <SavedDetails saved={saved} />}
    </div>
  );
}

function SavedDetails({ saved }: { saved: SavedIpaTest }) {
  const dev = saved.key.startsWith("dev/");
  const rows: [string, string][] = [
    ["Saved at", new Date(saved.saved_at).toLocaleString()],
    ["Where", `S3 bucket “${saved.bucket}”${dev ? " (development copy, under dev/)" : " (production)"}`],
    ["Recording", saved.recording],
    ["Result", saved.record],
    ["Your verdicts", saved.expected_count ? `${saved.expected_count} item(s) marked right/wrong` : "none (only the app's result was kept)"],
    ["Regression copy", `verdict_archive/${dev ? "dev" : "production"}/ipa_tests/ in the Django folder, made when Claude runs ipa_regression`],
  ];
  return (
    <div className="rounded border border-emerald-200 bg-emerald-50 p-2 text-xs text-gray-800">
      <table className="border-collapse">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label}>
              <td className="pr-3 py-0.5 align-top font-semibold whitespace-nowrap">{label}</td>
              <td className="py-0.5 font-mono break-all">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
