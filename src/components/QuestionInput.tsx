import type { ChildRef } from './TakeQuiz';
import type { QuestionProps } from './shared/types';
import { DynamicWordInputs } from './questions/DynamicWordInputs';
import { ButtonSelectCloze } from './questions/ButtonSelectCloze';
import { ButtonSelect } from './questions/ButtonSelect';
import { RadioQuestion } from './questions/RadioQuestion';
import { CheckboxQuestion } from './questions/CheckboxQuestion';
import DragDrop from './questions/dragdrop/DragDrop';
import SRNonContinuous from './questions/SRNonContinuous';
import { WordsSelect } from './questions/WordsSelect';
import { DropDowns } from './questions/DropDowns';
import SentenceScramble from './questions/SentenceScramble';
import WritingQuestion from './questions/WritingQuestion';
import ShadowingQuestion from './questions/ShadowingQuestion';
import SlowSpeakingQuestion from './questions/SlowSpeakingQuestion';
import PhonicsQuestion from './questions/PhonicsQuestion';
import { IpaClozeInputs } from './questions/IpaClozeInputs';

interface QuestionInputProps {
  question: QuestionProps;
  ref: React.Ref<ChildRef>;    // forwarded to the active question component (exposes getAnswer)
  submitted?: boolean;         // only used by ButtonSelectCloze (format 2)
}

/**
 * Renders the correct interactive question component for a question's `format`.
 * Shared by TakeQuiz / TakeVideoQuiz (and can be used by the live variants too).
 * The caller supplies a `key` (e.g. the question-attempt id) when it wants a fresh
 * input per question.
 */
// Every question type is centred: its input shrinks to its own width and sits in the middle (a
// full-width one, like Button Cloze's card, is unaffected). Used by all the quiz pages.
export default function QuestionInput(props: QuestionInputProps) {
  return (
    <div className="flex flex-col items-center w-full">
      <QuestionInputForFormat {...props} />
    </div>
  );
}

function QuestionInputForFormat({ question, ref, submitted }: QuestionInputProps) {
  const content = question.content;
  const content_language = question.content_language ?? 'en';

  switch (question.format) {
    case 1:
      return <DynamicWordInputs content={content} ref={ref} />;
    case 2:
      return (
        <ButtonSelectCloze
          content={content}
          content_language={content_language}
          choices={question.button_cloze_options}
          submitted={submitted}
          ref={ref}
        />
      );
    case 3:
      return <ButtonSelect content={content} ref={ref} />;
    case 4:
      return <RadioQuestion content={content} ref={ref} />;
    case 5:
      return <CheckboxQuestion content={content} ref={ref} />;
    case 6:
      return <DragDrop content={content} content_language={content_language} ref={ref} />;
    case 7:
      return <SRNonContinuous content={content} ref={ref} />;
    case 8:
      return <WordsSelect content={content} ref={ref} />;
    case 9:  // an older Shadowing question (now a Speaking question with Shadowing ticked)
    case 14: // Speaking, with or without Shadowing (the student can play the audio)
      return <ShadowingQuestion question={question} ref={ref} />;
    case 10:
      return <DropDowns content={content} ref={ref} />;
    case 12:
      return <SentenceScramble content={content} ref={ref} />;
    case 13:
      return <WritingQuestion content={content} ref={ref} />;
    case 15:
      return <PhonicsQuestion question={question} ref={ref} />;
    case 17: // Slow Speaking: the sentence word by word, a pause after each word
      return <SlowSpeakingQuestion question={question} ref={ref} />;
    case 16: // IPA Cloze: the student types IPA, slashes included, into the blanks
      return <IpaClozeInputs content={content} buttons={question.scoring_options?.ipa_buttons}
        hideWords={question.hide_text === true} ref={ref} />;
    default:
      return null;
  }
}
