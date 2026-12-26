import { ReferencePlayButton } from '../shadowing/StudentShadowing';
import type { QuestionProps } from './types';

// The Play button of a question's audio (chosen in the teacher app's New / Edit Question), or nothing
// when it has none. A Shadowing question (9) shows its own; a Speaking question's (14) is only the
// scoring reference, which students never hear; a Phonics (15) or Slow Speaking (17) question plays its own sounds.
export default function QuestionAudio({ question }: { question: QuestionProps }) {
  if (!question.audio?.url || [9, 14, 15, 17].includes(question.format)) return null;
  // key: a new player for each audio. The label doesn't say what the audio says: it may be the answer.
  return (
    <div className="my-3">
      <ReferencePlayButton key={question.audio.url} src={question.audio.url} label="Play the audio" />
    </div>
  );
}
