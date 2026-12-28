import type { QuestionAttemptAssesmentResultsProps } from "../shared/types";
import { parseDropDownContent } from "./clozeUtils";

interface Props {
  content: string;
  answer_key?: string;
  processQuestionResults?: QuestionAttemptAssesmentResultsProps
}

const DropDown = ({ content, answer_key }: Props) => {
  const parts = parseDropDownContent(content ?? "", answer_key);

  return (
    <div>
      {parts.map((part, index) =>
        part.blank
          ? <span key={index} className="font-semibold text-amber-700">{part.text}</span>
          : <span key={index}>{part.text}</span>
      )}
    </div>
  );
};

export default DropDown;
