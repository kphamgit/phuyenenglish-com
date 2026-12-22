import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import DOMPurify from 'dompurify';
import api from '../api';
import QuestionInput from './QuestionInput';
import QuestionAudio from './shared/QuestionAudio';
import { questionTypeName } from './shared/questionTypes';
import type { QuestionProps } from './shared/types';
import type { ChildRef } from './TakeQuiz';

// A practice (a quiz whose purpose is "practice", teacher app → Quizzes): the student answers each
// question until it's right. A wrong answer isn't final: "Try again", same question, their answer
// left as it was. Django grades every answer (api/practice_views.py; the page never gets the answer
// key) and counts the tries, which the summary at the end shows. Nothing is scored, and nothing
// counts in the quizzes' results.

interface PracticeRow { question_id: number; question_number: number; tries: number; solved: boolean }

type Feedback = 'none' | 'empty' | 'wrong' | 'correct';

// True when the answer has nothing in it: no blank filled, nothing chosen ("/" and "|" join the
// blanks of the cloze questions).
const isEmptyAnswer = (answer: string | undefined) => !answer || answer.replace(/[/|\s]/g, '') === '';

function SafeHTML({ content }: { content: string }) {
  const sanitized = DOMPurify.sanitize(content, {
    USE_PROFILES: { html: true },
    ALLOWED_TAGS: ['p', 'b', 'i', 'em', 'strong', 'a', 'ul', 'ol', 'li', 'br', 'span', 'div', 'img'],
    ALLOWED_ATTR: ['href', 'target', 'rel'],
  });
  return <div dangerouslySetInnerHTML={{ __html: sanitized }} />;
}

export default function TakePractice() {
  const { category_id, quiz_id } = useParams<{ category_id: string; quiz_id: string }>();
  const navigate = useNavigate();
  const childRef = useRef<ChildRef>(null);

  const [run, setRun] = useState(0);   // "Practice again" starts a new run
  const [attemptId, setAttemptId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [questions, setQuestions] = useState<QuestionProps[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<Feedback>('none');
  const [tries, setTries] = useState(0);
  const [checking, setChecking] = useState(false);
  const [summary, setSummary] = useState<PracticeRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A new run (on opening the practice, or "Practice again"). The guard stops React's development
  // double run of effects from starting two runs on the server.
  const started = useRef<string | null>(null);
  useEffect(() => {
    const key = `${quiz_id}:${run}`;
    if (started.current === key) return;
    started.current = key;
    setAttemptId(null);
    setSummary(null);
    setError(null);
    setIndex(0);
    setFeedback('none');
    setTries(0);
    api.post(`/api/practices/${quiz_id}/start/`)
      .then((res) => {
        setAttemptId(res.data.practice_attempt_id);
        setName(res.data.name);
        setSkipped(res.data.skipped ?? 0);
        // The answer key stays on the server.
        setQuestions(res.data.questions.map((q: QuestionProps) => ({ ...q, answer_key: '' })));
      })
      .catch((err) => {
        console.error('Error starting the practice:', err);
        setError(err.response?.data?.error ?? 'The practice could not be started.');
      });
  }, [quiz_id, run]);

  const question = questions[index];
  const isLast = index === questions.length - 1;

  const handleCheck = async () => {
    if (!question || attemptId === null || checking) return;
    const answer = childRef.current?.getAnswer();
    if (isEmptyAnswer(answer)) {
      setFeedback('empty');   // not counted as a try
      return;
    }
    setChecking(true);
    try {
      const res = await api.post(`/api/practice_attempts/${attemptId}/check/`,
        { question_id: question.id, user_answer: answer });
      setTries(res.data.tries);
      setFeedback(res.data.correct ? 'correct' : 'wrong');
    } catch (err) {
      console.error('Error checking the answer:', err);
      alert('Your answer could not be checked. Please try again.');
    } finally {
      setChecking(false);
    }
  };

  const handleNext = async () => {
    if (!isLast) {
      setIndex(index + 1);
      setFeedback('none');
      setTries(0);
      return;
    }
    try {
      const res = await api.post(`/api/practice_attempts/${attemptId}/finish/`);
      setSummary(res.data.questions);
    } catch (err) {
      console.error('Error finishing the practice:', err);
      alert('The practice could not be finished. Please try again.');
    }
  };

  const backToUnits = () => navigate(`/categories/${category_id}`);

  const handleEnd = () => {
    if (!window.confirm('End this practice now?')) return;
    backToUnits();
  };

  const box = 'relative flex flex-col items-center bg-amber-300 gap-6 p-4 w-full md:w-[calc(66.667%-200px)] mx-auto';

  if (error) {
    return (
      <div className={box}>
        <p className="text-red-800">{error}</p>
        <button className="bg-sky-700 hover:bg-sky-900 text-white px-3 py-1 rounded-md" onClick={backToUnits}>Back to the units</button>
      </div>
    );
  }

  if (summary) {
    const firstTry = summary.filter((r) => r.solved && r.tries === 1).length;
    return (
      <div className={box}>
        <h2 className="text-2xl font-bold">Practice finished!</h2>
        <p className="text-lg">Right on the first try: {firstTry} of {questions.length}</p>
        <table className="border-collapse bg-amber-50 text-left">
          <thead>
            <tr className="bg-amber-200"><th className="border px-3 py-1">Question</th><th className="border px-3 py-1">Tries</th></tr>
          </thead>
          <tbody>
            {summary.map((r) => (
              <tr key={r.question_id}>
                <td className="border px-3 py-1">{r.question_number}</td>
                <td className="border px-3 py-1">{r.tries}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex gap-3">
          <button className="bg-green-700 hover:bg-green-900 text-white px-3 py-2 rounded-md" onClick={() => setRun(run + 1)}>Practice again</button>
          <button className="bg-sky-700 hover:bg-sky-900 text-white px-3 py-2 rounded-md" onClick={backToUnits}>Back to the units</button>
        </div>
      </div>
    );
  }

  if (attemptId === null) return <div className={box}>Loading the practice…</div>;

  if (questions.length === 0) {
    return (
      <div className={box}>
        <p>This practice has no questions yet.</p>
        <button className="bg-sky-700 hover:bg-sky-900 text-white px-3 py-1 rounded-md" onClick={backToUnits}>Back to the units</button>
      </div>
    );
  }

  return (
    <div className={box}>
      <div className="absolute top-2 right-2 z-10">
        <button onClick={handleEnd} className="bg-red-600 hover:bg-red-800 text-white text-sm px-3 py-1 rounded-md">
          End Practice
        </button>
      </div>
      <div className="text-center">
        <div className="text-lg font-semibold">{name}</div>
        <div className="text-sm text-amber-900">Practice: answer each question until you get it right.</div>
        {skipped > 0 && <div className="text-xs text-amber-900">({skipped} question(s) of other types are not in the practice.)</div>}
      </div>

      <div className="flex flex-col items-center w-full">
        <div>
          Question {index + 1} of {questions.length}
          {questionTypeName(question.format) &&
            <span className="ml-2 inline-block rounded-full bg-teal-700 px-2 py-0.5 text-sm font-semibold text-white align-middle">{questionTypeName(question.format)}</span>}
        </div>
        <SafeHTML content={question.instructions ?? ''} />
        {question.prompt && <div className="mb-3 mt-5 text-amber-800 whitespace-pre-wrap">{question.prompt}</div>}
        <QuestionAudio question={question} />
        {/* key: a fresh input for each question; a wrong answer stays in place for the next try. */}
        <div className="my-5 w-full">
          <QuestionInput key={question.id} question={question} ref={childRef} />
        </div>

        {feedback === 'empty' && <p className="font-semibold text-amber-900">Answer the question first.</p>}
        {feedback === 'wrong' && (
          <div className="text-center">
            <p className="text-lg font-bold text-red-700">Not quite. Try again!</p>
            {question.hint && <p className="text-amber-900">Hint: {question.hint}</p>}
          </div>
        )}
        {feedback === 'correct' && (
          <p className="text-lg font-bold text-green-800">
            Correct! {tries === 1 ? 'On the first try.' : `After ${tries} tries.`}
          </p>
        )}

        {feedback === 'correct' ? (
          <button className="bg-sky-700 hover:bg-sky-900 text-white mt-5 px-4 py-2 rounded-md" onClick={handleNext}>
            {isLast ? 'Finish' : 'Next question'}
          </button>
        ) : (
          <button className="bg-green-700 hover:bg-green-900 text-white mt-5 px-4 py-2 rounded-md disabled:opacity-50"
            onClick={handleCheck} disabled={checking}>
            {checking ? 'Checking…' : 'Check'}
          </button>
        )}
      </div>
    </div>
  );
}
