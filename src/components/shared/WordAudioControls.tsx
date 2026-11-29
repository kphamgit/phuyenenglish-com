import { useState } from 'react';
import { wordAudioUrls } from './wordAudio';

// An <audio controls> player for a word: Matilda's file, switching to the older Azure file when hers
// doesn't exist (see wordAudio.ts). Give it a key per word so a new word starts from Matilda again.
export default function WordAudioControls({ text, autoPlay, className }: {
  text: string;
  autoPlay?: boolean;
  className?: string;
}) {
  const urls = wordAudioUrls(text);
  const [index, setIndex] = useState(0);
  return (
    <audio
      src={urls[Math.min(index, urls.length - 1)]}
      autoPlay={autoPlay}
      controls
      className={className}
      onError={() => setIndex((i) => (i < urls.length - 1 ? i + 1 : i))}
    />
  );
}
