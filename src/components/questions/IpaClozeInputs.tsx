import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { type ChildRef } from '../TakeQuiz';
import { IPA_CLOZE_SEPARATOR, fetchIpaSymbolButtons, ipaClozeParts, type IpaButton } from './ipaCloze';

// An IPA Cloze question (format 16): the English sentence with a box under each blank's word
// ("I [miss | /mɪs/] my family." shows "I miss my family." with a box under "miss"), where the student
// types its sounds in shorthand, slashes included (/mɪs/). The answer is the boxes joined with "|" (see ipaCloze.ts).
// Above them, a button for each sound the teacher chose for the question (scoring_options.ipa_buttons,
// by IPA: ɪ, iː, ʃ; for a question saved before that choice existed, all of them), showing and typing
// the sound's form from the phoneme list (ɪ, ee, sh) where the cursor is, in the box last used (the
// first box before any is used).
// With hideWords (the question's hide_text) the words aren't shown: only the boxes, filled in from the
// question's audio.

interface Props {
  content: string | undefined;
  buttons?: unknown;  // the question's scoring_options.ipa_buttons (sounds, in IPA)
  hideWords?: boolean;  // the question's hide_text
}

export const IpaClozeInputs = forwardRef<ChildRef, Props>(({ content, buttons: chosen, hideWords = false }, ref) => {
  const parts = useMemo(() => ipaClozeParts(content ?? ''), [content])
  const blankCount = parts.filter((p) => p.type === 'blank').length
  const [values, setValues] = useState<string[]>([])
  const chosenSounds = Array.isArray(chosen) ? chosen.filter((b): b is string => typeof b === 'string') : null
  const [all, setAll] = useState<IpaButton[]>([])
  const buttons = chosenSounds
    ? chosenSounds.map((ipa) => all.find((b) => b.ipa === ipa)).filter((b): b is IpaButton => !!b)
    : all
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  const lastBlank = useRef(0)

  useEffect(() => {  // every sound's button: its form, today
    let live = true
    fetchIpaSymbolButtons().then((b) => { if (live) setAll(b) })
    return () => { live = false }
  }, [])

  useImperativeHandle(ref, () => ({
    getAnswer: () => Array.from({ length: blankCount }, (_, i) => (values[i] ?? '').trim()).join(IPA_CLOZE_SEPARATOR),
  }), [blankCount, values])

  const setValue = (index: number, value: string) =>
    setValues((old) => {
      const next = [...old]
      next[index] = value.split(IPA_CLOZE_SEPARATOR).join('') // "|" separates the answers
      return next
    })

  const insert = (symbol: string) => {
    const index = lastBlank.current
    const input = inputs.current[index]
    const value = values[index] ?? ''
    const start = input?.selectionStart ?? value.length
    const end = input?.selectionEnd ?? value.length
    setValue(index, value.slice(0, start) + symbol + value.slice(end))
    requestAnimationFrame(() => {
      input?.focus()
      input?.setSelectionRange(start + symbol.length, start + symbol.length)
    })
  }

  return (
    <div>
    {buttons.length > 0 && blankCount > 0 && (
      <div className='flex flex-wrap items-center justify-center gap-1 mb-6 text-sm text-gray-600'>
        Type:
        {buttons.map((b) => (
          <button key={b.ipa} type='button' title={b.text !== b.ipa ? `${b.text} = ${b.ipa}` : `Type ${b.text}`}
            onMouseDown={(e) => e.preventDefault()} onClick={() => insert(b.text)}
            className='px-2 py-0.5 rounded border border-sky-300 bg-sky-100 text-gray-900 text-lg leading-none hover:bg-sky-200'>
            {b.text}
          </button>
        ))}
      </div>
    )}
    <div className='text-xl leading-loose whitespace-pre-wrap text-center'>
      {parts.map((part, i) => {
        if (part.type === 'text') return <span key={i}>{part.text}</span>
        const box = (
          <input
            key={i}
            ref={(el) => { inputs.current[part.index] = el }}
            onFocus={() => { lastBlank.current = part.index }}
            type='text'
            value={values[part.index] ?? ''}
            onChange={(e) => setValue(part.index, e.target.value)}
            aria-label={hideWords ? `Blank ${part.index + 1}: the sounds of the word you hear` : `Blank ${part.index + 1}: the sounds of "${part.word}"`}
            autoCapitalize='off'
            autoCorrect='off'
            autoComplete='off'
            spellCheck={false}
            size={Math.max(6, part.answer.length + 2)}
            className='mx-1 px-1 border-b-2 border-amber-600 bg-amber-50 text-center'
          />
        )
        // Hidden words: the box alone, in the word's place.
        if (hideWords) return box
        // The word in the sentence, its box right under it (the box may be wider than the word).
        return (
          <span key={i} className='inline-flex flex-col items-center align-top'>
            <span className='font-semibold text-blue-800'>{part.word}</span>
            {box}
          </span>
        )
      })}
    </div>
    </div>
  )
})
