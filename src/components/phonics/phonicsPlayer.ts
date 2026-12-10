import { fetchPhonicsPronounce } from "./phonicsClient";
import { VOICELESS_MARKER, pronounceModeFor, type PhonicsVoice } from "./phonicsPrompt";

// Plays a phonics string ("z, z, is", "s-, s-, miss") one sound after another: the student's Play
// button and the teacher's "Play string" both use it, so they sound the same.

export interface PhonicsItem {
  letter: string;
  voice: PhonicsVoice;
  key: string; // "voice:letter": "s-" (voiceless) and "s" are different sounds
}

// Pause between two sounds of one Play.
export const GAP_MS = 500;

export const phonicsItem = (letter: string, voice: PhonicsVoice): PhonicsItem => ({ letter, voice, key: `${voice}:${letter}` });

// An item: letters of any script, hyphens only between letters (PhonicsAnalyser's custom sounds such
// as "sờ-v", from assets/phonics/words/custom_phonemes.json), then the optional voiceless marker.
const ITEM = /^(\p{L}+(?:-\p{L}+)*)(-?)$/u;

// The teacher's input as Django's /api/phonics/send/ reads it: items separated by commas or spaces,
// "-" at the end = voiceless whatever `voice` says ("s-"), a "-" inside is part of a custom sound
// ("sờ-v"). NFC, as PhonicsAnalyser's lexicon keys are. Throws a message for an item it can't read.
export function parsePhonicsString(text: string, voice: PhonicsVoice): PhonicsItem[] {
  return text
    .normalize("NFC")
    .split(/[,\s]+/)
    .filter(Boolean)
    .map((token) => {
      const match = ITEM.exec(token);
      if (!match) {
        throw new Error(
          `"${token}": use letters only (a custom sound may have a "-" inside, e.g. sờ-v), with an optional "${VOICELESS_MARKER}" at the end for voiceless (e.g. s-).`,
        );
      }
      return phonicsItem(match[1].toLowerCase(), match[2] ? "voiceless" : voice);
    });
}

// Plays a clip and resolves when it has ended (or failed to play).
const playUrl = (url: string) =>
  new Promise<void>((resolve) => {
    const audio = new Audio(url);
    audio.onended = () => resolve();
    audio.onerror = () => resolve();
    audio.play().catch(() => resolve());
  });

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Fetches the clips `cache` doesn't have yet (blob urls, keyed by item.key; the caller revokes them).
// Rejects with the first failure.
export async function loadPhonicsItems(items: PhonicsItem[], cache: Map<string, string>): Promise<void> {
  const missing = [...new Map(items.map((it) => [it.key, it])).values()].filter((it) => !cache.has(it.key));
  const results = await Promise.allSettled(
    missing.map(async (it) => {
      const { blob } = await fetchPhonicsPronounce(it.letter, pronounceModeFor(it.voice));
      cache.set(it.key, URL.createObjectURL(blob));
    }),
  );
  const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failed) throw failed.reason;
}

// Plays the loaded items in order, GAP_MS apart.
export async function playPhonicsItems(items: PhonicsItem[], cache: Map<string, string>): Promise<void> {
  for (const [i, it] of items.entries()) {
    if (i > 0) await pause(GAP_MS);
    const url = cache.get(it.key);
    if (url) await playUrl(url);
  }
}
