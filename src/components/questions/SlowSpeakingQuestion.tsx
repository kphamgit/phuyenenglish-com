import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import api from '../../api';
import type { ChildRef } from '../TakeQuiz';
import type { PhonicsQuestionTake, QuestionProps } from '../shared/types';
import { useRecorder } from '../shadowing/useRecorder';
import SlowSpeakingResultView from '../slowSpeaking/SlowSpeakingResult';
import { isTargetBreak, loadWordClips, playWords, targetSoundsText, type SlowSpeakingResult } from '../slowSpeaking/slowSpeakingClient';
import RecordButton from './RecordButton';

// A Slow Speaking question (format 17): the student says the sentence (the content) slowly, word by
// word, with a clear pause after each word, and checks the take. Django
// (/api/slow_speaking/assess_question/) has VoiceAnalyzer score it as a live Slow Speaking take
// (every word ending with a target sound has it right, and every target pair is separated), pass or
// fail, and keeps the points under a one-time token; getAnswer() gives that token, so the quiz's
// Submit counts the last checked take. scoring_options (teacher app): target_sound ("z", or two:
// "s,z"); target_breaks, the pairs to say apart (the break after word i, from 0; missing: every
// pair); normalize, whether the take is raised to full volume before it's sent; listen_first,
// whether there's a Listen button (the words one by one, as a model).

type Assessed = SlowSpeakingResult & { question_take: PhonicsQuestionTake };

export default function SlowSpeakingQuestion({ question, ref }: { question: QuestionProps; ref: React.Ref<ChildRef> }) {
  const options = question.scoring_options ?? {};
  // The pairs to say apart; null on questions saved before they could be picked (every pair).
  const targetBreaks = Array.isArray(options.target_breaks) ? (options.target_breaks as number[]) : null;
  const { recording, converting, take, error: recorderError, record: startRecording, stop } =
    useRecorder({ normalize: options.normalize === true });
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<Assessed | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [playing, setPlaying] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [playError, setPlayError] = useState(false);
  const error = recorderError ?? checkError;

  // The words as written ("He is happy." -> He, is, happy), for the display and the model.
  const words = useMemo(() => question.content.replace(/[.!?]+\s*$/, '').split(/\s+/).filter(Boolean), [question.content]);
  const targetSound = typeof options.target_sound === 'string' ? options.target_sound : '';

  // The word clips played so far (blob urls), released when the question goes away.
  const clips = useRef(new Map<string, string>());
  useEffect(() => {
    const kept = clips.current;
    return () => {
      kept.forEach((url) => URL.revokeObjectURL(url));
      kept.clear();
    };
  }, []);

  useImperativeHandle(ref, () => ({ getAnswer: () => result?.question_take.token ?? '' }), [result]);

  const play = async () => {
    if (playing !== 'idle') return;
    setPlayError(false);
    setPlaying('loading');
    try {
      await loadWordClips(words, clips.current);
      setPlaying('playing');
      await playWords(words, clips.current);
    } catch (err) {
      console.error('SlowSpeakingQuestion: loading the words failed:', err);
      setPlayError(true);
    } finally {
      setPlaying('idle');
    }
  };

  // A new take replaces the result of the previous one.
  const record = () => {
    setResult(null);
    setCheckError(null);
    void startRecording();
  };

  const check = async () => {
    if (!take || checking) return;
    setChecking(true);
    setCheckError(null);
    try {
      const form = new FormData();
      form.append('question_id', String(question.id));
      form.append('recorded_file', take.wav, 'recording.wav');
      const res = await api.post('/api/slow_speaking/assess_question/', form);
      setResult(res.data as Assessed);
    } catch (err) {
      console.error('SlowSpeakingQuestion: scoring failed:', err);
      const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
      setCheckError(message ?? 'Scoring your recording failed. Please try again.');
    } finally {
      setChecking(false);
    }
  };

  const t = result?.question_take;

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <p className="text-xs uppercase tracking-wide text-orange-700 font-semibold">Say it slowly, word by word</p>
      <p className="m-0 text-3xl font-bold tracking-wide text-gray-900">
        {targetBreaks
          ? words.map((w, i) => (
              <span key={i}>
                {w}
                {i < words.length - 1 && (isTargetBreak(targetBreaks, i)
                  ? <span className="px-2 text-orange-600" aria-label="pause">|</span>
                  : ' ')}
              </span>
            ))
          : words.join('  ·  ')}
      </p>
      <p className="m-0 text-base text-gray-800">
        {targetBreaks
          ? 'Say every word clearly, with a short pause at every |: don’t link those words.'
          : 'Say every word clearly, with a short pause after each one: don’t link the words.'}
        {targetSound && (
          <>
            {' '}Make the ending{' '}
            <span className="font-mono text-xl font-bold text-orange-800">{targetSoundsText(targetSound).replace(' and ', ' or ')}</span> clear.
          </>
        )}
      </p>
      {options.listen_first === true && (
        <button
          type="button"
          onClick={() => void play()}
          // Not while recording: the microphone would hear it.
          disabled={playing !== 'idle' || recording}
          className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-5 py-2 text-xl font-bold text-white hover:bg-orange-700 disabled:opacity-50"
        >
          <span aria-hidden>{playing === 'idle' ? '▶' : '…'}</span>
          {playing === 'loading' ? 'Loading' : playing === 'playing' ? 'Playing' : 'Listen'}
        </button>
      )}
      {playError && <p className="text-red-600" role="alert">⚠️ The words couldn’t be played. Please try again.</p>}

      <div className="mt-4 w-full">
        <RecordButton
          recording={recording}
          canStart={!(converting || checking || playing !== 'idle')}
          hasTake={!!take}
          onStart={record}
          onStop={stop}
          blink
        >
          {recording && (
            <span className="flex items-center gap-2 text-sm text-red-600" role="status">
              <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" />
              Recording…, click to stop
            </span>
          )}
          {converting && <span className="text-sm text-gray-600">Preparing your recording…</span>}
        </RecordButton>
      </div>

      {take && !recording && !result && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <label className="flex items-center gap-3 text-sm text-gray-700">
            Your recording
            <audio key={take.url} src={take.url} controls />
          </label>
          <button
            type="button"
            onClick={() => void check()}
            disabled={checking || converting}
            className="px-4 py-2 rounded-md bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-50"
          >
            {checking ? 'Checking… (a few seconds)' : 'Check my recording'}
          </button>
        </div>
      )}

      {error && <p className="text-red-600" role="alert">⚠️ {error}</p>}

      {result && t && (
        <>
          <SlowSpeakingResultView result={result} audioUrl={take?.url} />
          <p className={`font-semibold ${t.passed ? 'text-green-700' : 'text-amber-700'}`} role="status">
            {t.points} / {t.max_points} points.{' '}
            <span className="font-normal text-gray-700">
              {t.passed ? 'Click Submit.' : 'Record again to try for more, or click Submit.'}
            </span>
          </p>
        </>
      )}
    </div>
  );
}
