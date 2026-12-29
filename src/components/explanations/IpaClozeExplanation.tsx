import { useMemo } from "react";
import type { QuestionAttemptAssesmentResultsProps } from "../shared/types";
import { ipaClozeParts } from "../questions/ipaCloze";

// The result of an IPA Cloze question (format 16): the sentence with each blank's word followed by its right answers
// (in today's shorthand, from Django: results' "answers"; as the teacher wrote them for older results),
// then the student's own, wrong ones in red and struck through. Answers were compared as IPA, so a right one may be spelled differently from the key.
// Below, Django's reason for each answer it couldn't read ("i" isn't allowed: use the IPA symbol ɪ…).

type Props = {
  content: string;
  processQuestionResults?: QuestionAttemptAssesmentResultsProps
};

const IpaClozeExplanation = ({ content, processQuestionResults }: Props) => {
  const parts = useMemo(() => ipaClozeParts(content), [content])
  const results = processQuestionResults?.cloze_question_results ?? []
  const notes = [...new Set(results.map((r) => r.note).filter((n): n is string => !!n))]

  const sentence = (mode: "answer_key" | "user_answer") => parts.map((part, i) => {
    if (part.type === 'text') return <span key={i}>{part.text}</span>
    const result = results[part.index]
    const word = <span>{part.word} </span>  // "I miss /mɪs/ my family."
    if (mode === "answer_key") {
      const right = result?.answers?.length ? result.answers : part.answer.split('*').map((a) => a.trim())
      return <span key={i}>{word}<b className="text-green-700">{right.join(' or ')}</b></span>
    }
    const given = result?.user_answer || '(empty)'
    return <span key={i}>{word}{result?.error_flag
      ? <b className="text-red-700 line-through">{given}</b>
      : <b className="text-green-700">{given}</b>}</span>
  })

  return (
    <div className="text-left">
      <div className="mt-3">{sentence("answer_key")}</div>
      <div className="mt-3 text-gray-700">
        <span className="font-semibold">Your answer: </span>{sentence("user_answer")}
      </div>
      {notes.length > 0 && (
        <ul className="mt-3 rounded-md bg-amber-50 border border-amber-300 px-3 py-2 text-amber-900 space-y-1">
          {notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
    </div>
  )
}

export default IpaClozeExplanation;
