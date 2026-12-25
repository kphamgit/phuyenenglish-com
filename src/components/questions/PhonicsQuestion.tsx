import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import api from '../../api';
import type { ChildRef } from '../TakeQuiz';
import type { PhonicsQuestionTake, QuestionProps } from '../shared/types';
import { loadPhonicsItems, parsePhonicsString, playPhonicsItems } from '../phonics/phonicsPlayer';
import { useRecorder } from '../shadowing/useRecorder';
import RecordButton from './RecordButton';

// A Phonics question (format 15): the student says the letters and words of the content ("z, z, is")
// and checks the take. Django (/api/phonics/assess_question/) has PhonicsAnalyser score it, pass or
// fail, and keeps the points under a one-time token; getAnswer() gives that token, so the quiz's
// Submit counts the last checked take. Django also keeps every checked take (the recording and the
// result) in S3 for the teacher to judge later (audios/student_phonics_question_recordings/). scoring_options (teacher app): target_sound, the sound that
// decides, or two ("s,z": each word is checked for its own, every scored word must pass); listen_first, whether there's a Play button; normalize,
// whether the take is raised to full volume before it's sent.

interface ItemResult {
  index: number;
  target: string;
  counts: boolean;   // false: practice (a letter, or a word without the target sound)
  passed: boolean;
  missing: boolean;  // not heard
  tip: string | null;
  heard_phonemes: string[]; // what the app heard, as IPA sounds
  target_sound?: string | null; // the word's own target sound (one of target_sound's)
  targets?: { sound: string }[]; // each target sound the word was checked for (a word may have both)
}

interface Assessed {
  target_sound: string | null; // "z", or two: "s,z"
  items: ItemResult[];
  feedback: string[];
  question_take: PhonicsQuestionTake;
}

export default function PhonicsQuestion({ question, ref }: { question: QuestionProps; ref: React.Ref<ChildRef> }) {
  // The sound as it is (raising the loudness would also raise the noise around soft sounds), unless
  // the teacher saved the question with "Normalize volume" (scoring_options.normalize), as Live Phonics.
  const { recording, converting, take, error: recorderError, record: startRecording, stop } =
    useRecorder({ normalize: question.scoring_options?.normalize === true });
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<Assessed | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [playing, setPlaying] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [playError, setPlayError] = useState(false);
  const error = recorderError ?? checkError;

  // The items to say; Django refused the content when it was saved if it can't be read.
  const items = useMemo(() => {
    try {
      return parsePhonicsString(question.content, 'voiced_english');
    } catch {
      return [];
    }
  }, [question.content]);

  // The clips played so far (blob urls), released when the question goes away.
  const urls = useRef(new Map<string, string>());
  useEffect(() => {
    const kept = urls.current;
    return () => {
      kept.forEach((url) => URL.revokeObjectURL(url));
      kept.clear();
    };
  }, []);

  useImperativeHandle(ref, () => ({ getAnswer: () => result?.question_take.token ?? '' }), [result]);

  const play = async () => {
    setPlayError(false);
    setPlaying('loading');
    try {
      await loadPhonicsItems(items, urls.current);
      setPlaying('playing');
      await playPhonicsItems(items, urls.current);
    } catch (err) {
      console.error('PhonicsQuestion: loading the sounds failed:', err);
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
      const res = await api.post('/api/phonics/assess_question/', form);
      setResult(res.data as Assessed);
    } catch (err) {
      console.error('PhonicsQuestion: scoring failed:', err);
      const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
      setCheckError(message ?? 'Scoring your recording failed. Please try again.');
    } finally {
      setChecking(false);
    }
  };

  const listenFirst = question.scoring_options?.listen_first !== false;
  const passed = result?.question_take.passed;
  // With two target sounds, which one each scored word was checked for.
  const twoTargets = !!result?.target_sound?.includes(',');
  const wordTargets = (it: ItemResult) =>
    (it.targets?.length ? it.targets.map((t) => t.sound) : it.target_sound ? [it.target_sound] : [])
      .map((t) => `/${t}/`).join(' ');

  return (
    <div className="flex flex-col gap-3">
      <p className="text-center text-xs uppercase tracking-wide text-teal-700 font-semibold">
        {listenFirst ? 'Listen, then say each one' : 'Say each one'}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {listenFirst && (
          <button
            type="button"
            onClick={() => void play()}
            // Not while recording: the microphone would hear it.
            disabled={playing !== 'idle' || recording || items.length === 0}
            className="px-4 py-2 rounded-md bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-50"
          >
            {playing === 'loading' ? 'Loading…' : playing === 'playing' ? 'Playing…' : '▶ Play'}
          </button>
        )}
        {question.content.split(/[,\s]+/).filter(Boolean).map((item, i) => (
          <span key={i} className="rounded-md border border-teal-300 bg-white px-3 py-1 text-2xl font-bold text-teal-900">
            {item}
          </span>
        ))}
      </div>
      {items.some((it) => it.voice === 'voiceless') && (
        <p className="text-center text-sm text-gray-600">“-” means: only air, no voice.</p>
      )}
      {playError && <p className="text-center text-red-600" role="alert">⚠️ The sounds couldn’t be played. Please try again.</p>}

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

      {take && !recording && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <label className="flex items-center gap-3 text-sm text-gray-700">
            Your recording
            <audio key={take.url} src={take.url} controls />
          </label>
          {!result && (
            <button
              type="button"
              onClick={() => void check()}
              disabled={checking || converting}
              className="px-4 py-2 rounded-md bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-50"
            >
              {checking ? 'Checking… (a few seconds)' : 'Check my recording'}
            </button>
          )}
        </div>
      )}

      {error && <p className="text-center text-red-600" role="alert">⚠️ {error}</p>}

      {result && (
        <>
          <p className={`font-semibold ${passed ? 'text-green-700' : 'text-amber-700'}`} role="status">
            {passed ? 'Passed' : 'Not yet'}: {result.question_take.points} / {result.question_take.max_points} points.{' '}
            <span className="font-normal text-gray-700">
              {passed ? 'Click Submit.' : 'Record again to try for more, or click Submit.'}
            </span>
          </p>
          <ul className="flex flex-col gap-1 rounded-md border border-teal-300 bg-white p-4 text-left">
            {result.items.map((it) => (
              <li key={it.index} className="flex flex-wrap items-baseline gap-2">
                {it.counts ? (
                  <span className={it.passed ? 'text-green-700' : 'text-red-600'}>
                    {it.passed ? '✓' : '✗'}
                    <span className="sr-only">{it.passed ? ' correct' : ' not correct'}</span>
                  </span>
                ) : (
                  <span className="text-gray-400" aria-hidden>•</span>
                )}
                <span className="font-bold text-teal-900">{it.target}</span>
                {twoTargets && it.counts && wordTargets(it) && <span className="text-sm text-gray-500">{wordTargets(it)}</span>}
                {!it.counts && <span className="text-sm text-gray-500">practice</span>}
                {it.counts && !it.passed && (
                  <span className="text-sm text-gray-700">{it.tip ?? (it.missing ? 'Not heard.' : 'Try again.')}</span>
                )}
              </li>
            ))}
          </ul>
          {/* What isn't about one item, e.g. that fewer items were heard than asked for. */}
          {result.feedback
            .filter((line) => !result.items.some((it) => it.tip && line.includes(it.tip)))
            .map((line) => <p key={line} className="text-sm text-gray-700">{line}</p>)}
        </>
      )}
    </div>
  );
}
