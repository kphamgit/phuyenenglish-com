import { ReferencePlayButton } from '../shadowing/StudentShadowing';
import type { QuestionProps } from './types';

// The Play button of a question's audio (chosen in the teacher app's New / Edit Question), or nothing
// when it has none. A Shadowing question (9) shows its own; a Speaking question's (14) is only the
// scoring reference, which students never hear.
export default function QuestionAudio({ question }: { question: QuestionProps }) {
  if (!question.audio?.url || question.format === 9 || question.format === 14) return null;
  // key: a new player for each audio. The label doesn't say what the audio says: it may be the answer.
  return (
    <div className="my-3">
      <ReferencePlayButton key={question.audio.url} src={question.audio.url} label="Play the audio" />
    </div>
  );
}
