import type { QuestionProps } from './types';

// Shadowing (9), Speaking (14) and Phonics (15) questions are answered by a checked recording: their
// answer is the take's token, so without one there's nothing to submit yet.
const RECORDED_FORMATS = [9, 14, 15];

// Whether the student still has to record and check; tells them so.
export function needsRecording(question: QuestionProps | null | undefined, answer: string | undefined): boolean {
  if (!question || !RECORDED_FORMATS.includes(question.format) || answer) return false;
  alert('Record yourself and click “Check my recording” first.');
  return true;
}
