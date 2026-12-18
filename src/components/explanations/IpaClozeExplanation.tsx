import { useMemo } from "react";
import type { QuestionAttemptAssesmentResultsProps } from "../shared/types";
import { ipaClozeParts } from "../questions/ipaCloze";

// The result of an IPA Cloze question (format 16): the content with the right answers in the blanks
// (in shorthand, as the teacher wrote them), then the student's own, wrong ones in red and struck
// through. Answers were compared as IPA, so a right one may be spelled differently from the key.

type Props = {
  content: string;
  processQuestionResults?: QuestionAttemptAssesmentResultsProps
};

const IpaClozeExplanation = ({ content, processQuestionResults }: Props) => {
  const parts = useMemo(() => ipaClozeParts(content), [content])
  const results = processQuestionResults?.cloze_question_results ?? []

  const sentence = (mode: "answer_key" | "user_answer") => parts.map((part, i) => {
    if (part.type === 'text') return <span key={i}>{part.text}</span>
    const result = results[part.index]
    if (mode === "answer_key") {
      return <b key={i} className="text-green-700">{part.answer.split('*').map((a) => a.trim()).join(' or ')}</b>
    }
    const given = result?.user_answer || '(empty)'
    return result?.error_flag
      ? <b key={i} className="text-red-700 line-through">{given}</b>
      : <b key={i} className="text-green-700">{given}</b>
  })

  return (
    <div className="text-left">
      <div className="mt-3">{sentence("answer_key")}</div>
      <div className="mt-3 text-gray-700">
        <span className="font-semibold">Your answer: </span>{sentence("user_answer")}
      </div>
    </div>
  )
}

export default IpaClozeExplanation;
