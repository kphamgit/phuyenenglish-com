import api from '../../api';

// The 9 Neural2 en-US voices, offered by the SSML Convert modal; with none specified,
// playPromptTts picks a random one.
export const NEURAL2_VOICES = [
  'en-US-Neural2-A', 'en-US-Neural2-C', 'en-US-Neural2-D', 'en-US-Neural2-E',
  'en-US-Neural2-F', 'en-US-Neural2-G', 'en-US-Neural2-H', 'en-US-Neural2-I',
  'en-US-Neural2-J',
];
const randomNeural2Voice = (): string =>
  NEURAL2_VOICES[Math.floor(Math.random() * NEURAL2_VOICES.length)];

// Speak text (or SSML) via Google TTS at 0.75x speed. Pass `voice` to use a specific
// Neural2 voice; omit it to fall back to a random voice.
// Returns the Promise so callers can react to autoplay being blocked, if needed.
export const playPromptTts = (text: string, voice?: string): Promise<void> => {
  const clean = (text ?? '').trim();
  if (!clean) return Promise.resolve();
  return api
    .get('/english/google_tts/', {
      params: { text: clean, voice: voice || randomNeural2Voice(), rate: 0.75 },
      responseType: 'blob',
    })
    .then((res) => {
      const url = URL.createObjectURL(res.data);
      const audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      return audio.play().catch(() => URL.revokeObjectURL(url));
    })
    .catch((err) => {
      console.error('Google TTS failed:', err);
    });
};
