// Word audio, in Azure's "tts-audio" container (same rules as the teacher app's dictionaryAudio.ts
// and the backend's english/word_audio.py):
//   elevenlabs/matilda/<word>.mp3        the default ElevenLabs voice, normal speed (1.0)
//   elevenlabs/matilda/slow/<word>.mp3   the same, slow (0.7)
//   <word>.mp3, slow_<word>.mp3          the older Azure voice: the fallback until every word has
//                                        Matilda audio. French words only have these ("fr_<word>.mp3").
// The dictionary plays the Azure voice (a part of speech's audio_blob), and Matilda only when there
// is no Azure file (audio_voices says which voices an entry has). A loose word (a quiz word, a card)
// is tried in Matilda's voice first and falls back to the Azure file when hers doesn't exist.

export const TTS_BASE = 'https://kphamazureblobstore.blob.core.windows.net/tts-audio/';
export const WORD_VOICE = 'matilda';

// The file name for a word: lowercase, trimmed, curly apostrophes straight, spaces as "_".
export const wordKey = (text: string) =>
  text.trim().toLowerCase().replace(/[‘’ʼ]/g, "'").replace(/\s+/g, '_');

export const voiceUrl = (key: string, slow = false, folder = WORD_VOICE) =>
  `${TTS_BASE}elevenlabs/${folder}/${slow ? 'slow/' : ''}${encodeURIComponent(key)}.mp3`;

// The older Azure file, named by the word exactly as written.
export const legacyUrl = (text: string, language?: string) =>
  `${TTS_BASE}${language === 'fr' ? 'fr_' : ''}${text}.mp3`;

// The files to try for a word, best first.
export const wordAudioUrls = (text: string, language?: string): string[] =>
  language === 'fr' || !wordKey(text)
    ? [legacyUrl(text, language)]
    : [voiceUrl(wordKey(text)), legacyUrl(text, language)];

export type PlayOutcome = 'ended' | 'missing';

// Play the first of the urls that loads. One <audio> element is reused for every try, so the
// browser's permission to play (given by the student's click) carries over to the fallback.
// done: "ended" when it finished playing, "missing" when none could be played (or the browser
// blocked playing). stop(): pause and give up.
export function playUrls(urls: string[], playbackRate = 1): { done: Promise<PlayOutcome>; stop: () => void } {
  const audio = new Audio();
  audio.defaultPlaybackRate = playbackRate; // kept across src changes (playbackRate is reset on load)
  let attempt = -1;
  let settled = false;
  let resolveDone: (outcome: PlayOutcome) => void = () => {};
  const done = new Promise<PlayOutcome>((resolve) => { resolveDone = resolve; });
  const finish = (outcome: PlayOutcome) => {
    if (settled) return;
    settled = true;
    resolveDone(outcome);
  };
  const next = () => {
    attempt += 1;
    if (attempt >= urls.length) { finish('missing'); return; }
    const mine = attempt;
    audio.src = urls[mine];
    audio.playbackRate = playbackRate;
    audio.play().catch((err) => fail(mine, err));
  };
  // A failure of an earlier try (e.g. its play() rejected after we moved on) is ignored.
  const fail = (which: number, err?: unknown) => {
    if (settled || which !== attempt) return;
    if (err instanceof DOMException && err.name === 'NotAllowedError') { finish('missing'); return; }
    next();
  };
  audio.onerror = () => fail(attempt);
  audio.onended = () => finish('ended');
  next();
  return { done, stop: () => { finish('missing'); audio.pause(); } };
}

// A word the student clicks: Matilda's file, or the older one when she has none yet.
export const playWord = (text: string, opts: { language?: string; playbackRate?: number } = {}) =>
  playUrls(wordAudioUrls(text, opts.language), opts.playbackRate);

// Normal, then (after a short pause) slow.
const playPair = (normalUrl: string, slowUrl: string) => {
  playUrls([normalUrl]).done.then((outcome) => {
    if (outcome === 'ended') setTimeout(() => { playUrls([slowUrl]); }, 250);
  });
};

// A dictionary part of speech's Play button: its Azure audio, else the word in Matilda's voice (words
// added while ElevenLabs was used, 2026-11-29 to 2026-12-30). null when there's neither.
export const dictionaryPlayer = (
  entry: { audio_voices?: string[]; audio_key?: string },
  pos: { audio_blob?: string },
): (() => void) | null => {
  if (pos.audio_blob) {
    const blob = pos.audio_blob;
    return () => playPair(`${TTS_BASE}${blob}.mp3`, `${TTS_BASE}slow_${blob}.mp3`);
  }
  if (entry.audio_key && (entry.audio_voices ?? []).includes(WORD_VOICE)) {
    const key = entry.audio_key;
    return () => playPair(voiceUrl(key), voiceUrl(key, true));
  }
  return null;
};
