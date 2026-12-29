import api from "../../api";

// What students see in place of an IPA sound ("ʃ" -> "sh"): the list kept in Django (teacher app →
// Phoneme Aliases), where each label is also what teachers type for the sound in IPA Training.
// loadPhonemeAliases() fetches it when the app starts; until then, or if that fails, every sound
// shows its IPA symbol.
let activeAliases: Record<string, string> = {};
// Every form that reads as a sound (labels, extra shorthands, the IPA symbols), longest first, a
// capital form before a lowercase one of the same length: what joinSounds() checks against.
let typedForms: string[] = [];

type AliasesPayload = {
  display: Record<string, string>;
  aliases?: Record<string, string>;
  sounds?: { ipa: string }[];
};

/** Fetch the list from Django (no login needed) and use it from now on; if that fails, sounds
 * keep showing their IPA symbols. Called once when the student app starts. */
export async function loadPhonemeAliases(): Promise<void> {
  try {
    const res = await api.get<AliasesPayload>("/api/phoneme_aliases/");
    if (!res.data || typeof res.data.display !== "object") return;
    activeAliases = res.data.display;
    const forms = new Set([...Object.keys(res.data.aliases ?? {}), ...(res.data.sounds ?? []).map((s) => s.ipa)]);
    typedForms = [...forms]
      .filter(Boolean)
      .sort((a, b) => b.length - a.length || Number(a === a.toLowerCase()) - Number(b === b.toLowerCase()));
  } catch (err) {
    console.error("Loading the phoneme aliases failed; showing IPA symbols.", err);
  }
}

// Azure's spellings of the same sounds as the list's: ligatures, and "i" / "u" without "ː".
const SAME_SOUND: Record<string, string> = { "ʧ": "tʃ", "ʤ": "dʒ", "ɝ": "ɜː", "ɜ": "ɜː" };

/** An IPA sound (Azure's, or CMU's) as students see it: its label, else the IPA itself. */
export function formatPhoneme(phoneme: string, alphabet: "IPA" | "SAPI" = "IPA"): string {
  const trimmed = phoneme.trim();
  if (!trimmed || alphabet !== "IPA") return trimmed;
  const same = SAME_SOUND[trimmed] ?? trimmed;
  // Azure may return "i" where the list has "iː" (or the other way round).
  for (const key of [same, same.replace(/ː/g, ""), `${same}ː`]) {
    if (activeAliases[key]) return activeAliases[key];
  }
  return trimmed;
}

// How a text reads, form by form, the way IPA Training reads it: the longest form wins; a lowercase
// form matches any case, a capital one only as written ("TH" is ð, "th" θ); anything else is one
// character on its own.
function readForms(text: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    const form = typedForms.find((f) => {
      const piece = text.slice(i, i + f.length);
      return f === f.toLowerCase() ? piece.toLowerCase() === f : piece === f;
    });
    const len = form ? form.length : 1;
    out.push(text.slice(i, i + len));
    i += len;
  }
  return out;
}

/** A word's IPA sounds as students see them, written together ("ˈprahblờm"), each through its label,
 * stress marks kept. A hyphen goes only where two neighbours would otherwise read as different
 * sounds ("ˈhaht-hows": "th" alone would be θ). */
export function joinSounds(phonemes: string[]): string {
  let text = "";
  let segment = ""; // the part since the last hyphen or stress mark
  for (const p of phonemes) {
    const mark = /^[ˈˌ]/.test(p) ? p[0] : "";
    const label = formatPhoneme(p.slice(mark.length));
    if (mark || !segment) {
      text += mark + label;
      segment = label;
      continue;
    }
    const apart = [...readForms(segment), ...readForms(label)];
    const together = readForms(segment + label);
    const same = apart.length === together.length && apart.every((f, k) => f === together[k]);
    if (same) {
      text += label;
      segment += label;
    } else {
      text += `-${label}`;
      segment = label;
    }
  }
  return text;
}

/** What Azure heard for a word (Django's heard_word / heard_phonemes): the heard word ("ship" for a
 * reference "sheep"), else its heard sounds ("/sh ɪ p/"), else the reference word (older results,
 * or no phonemes). `differs`: heard otherwise than the reference word. */
export function heardLabel(
  w: { word: string; heard_word?: string | null; heard_phonemes?: string[] },
  alphabet: "IPA" | "SAPI" = "IPA",
): { text: string; differs: boolean } {
  if (w.heard_word) return { text: w.heard_word, differs: w.heard_word.toLowerCase() !== w.word.toLowerCase() };
  const sounds = (w.heard_phonemes ?? []).map((p) => formatPhoneme(p, alphabet)).join(" ");
  return sounds ? { text: `/${sounds}/`, differs: true } : { text: w.word, differs: false };
}
