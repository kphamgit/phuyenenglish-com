// Custom display labels for Azure Speech IPA phonemes.
// Keys are the IPA strings returned by Azure (en-US); values are what you want shown
// on the waveform overlay, phoneme table, and N-best "heard" hints.
// Comment out or delete any entry to keep Azure's original IPA symbol.

export const PHONEME_ALIASES: Record<string, string> = {
  // --- Vowels & Diphthongs ---
  "i": "ee",     // eat, sheep (Azure en-US usually returns "i" without "ː")
  "iː": "ee",    // it, ship
  "eɪ": "ay",    // say, nation
  "ɛ": "eh",     // bed, get
  "æ": "ae",     // cat, bat
  "ɑ": "ah",     // father, hot
  "ɑː": "ah",
  "ɔ": "aw",     // caught, saw
  "ɔː": "aw",
  "oʊ": "oh",    // boat, go
  "ʊ": "uu",     // book, put
  "u": "oo",     // food, too
  "uː": "oo",
  "ʌ": "uh",     // cup, but
  "ə": "uh",     // about, sofa (schwa)
  "ɝ": "er",     // bird, fur (stressed)
  "ɜː": "er",
  "ɚ": "er",     // teacher, butter (unstressed)
  "aɪ": "ai",    // my, time
  "aʊ": "ow",    // now, out
  "ɔɪ": "oy",    // boy, coin

  // --- Consonants (p, b, t, d, k, g, s, z, m, n, l, etc. stay as-is) ---
  "ʃ": "sh",     // she, nation
  "ʒ": "zh",     // vision, measure
  "tʃ": "ch",    // chin, watch
  "ʧ": "ch",
  "dʒ": "j",     // joy, edge
  "ʤ": "j",
  "θ": "th",     // think, bath (voiceless)
  "ð": "dh",     // this, weather (voiced)
  "ŋ": "ng",     // sing, long
  "ɹ": "r",      // red
  "j": "y",      // yes
};

/** Map an Azure IPA phoneme to its custom display label (falls back to raw IPA). */
export function formatPhoneme(phoneme: string, alphabet: "IPA" | "SAPI" = "IPA"): string {
  const trimmed = phoneme.trim();
  if (!trimmed || alphabet !== "IPA") return trimmed;
  if (trimmed in PHONEME_ALIASES) return PHONEME_ALIASES[trimmed];
  // Fallback if Azure returns e.g. "iː" when only "i" is in the table (or vice versa).
  const withoutLength = trimmed.replace(/ː/g, "");
  if (withoutLength in PHONEME_ALIASES) return PHONEME_ALIASES[withoutLength];
  return trimmed;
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
