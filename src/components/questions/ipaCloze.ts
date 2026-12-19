import api from '../../api';

// IPA Cloze questions (format 16): the student types a word's sounds in shorthand, slashes included
// ("piːs" is /pees/; the list is Django's api/ipa_aliases.json). The content marks each blank with
// its English word and answer in square brackets, separated by "|": "I [miss | /mɪs/] my family."
// The student sees the sentence with a box under "miss". A blank may list several right answers with
// "*" ("[piece | /pees/*/pis/]"). Django turns both the answer and the key into IPA and compares them
// (api/ipa_cloze.py); the answers are sent joined with "|", which can't be typed into a blank.

export type IpaClozePart =
  | { type: 'text'; text: string }
  | { type: 'blank'; index: number; word: string; answer: string }

export const IPA_CLOZE_SEPARATOR = '|'

// The content as text and blanks, in order.
export function ipaClozeParts(content: string): IpaClozePart[] {
  const parts: IpaClozePart[] = []
  let index = 0
  content.split(/(\[[^[\]]*\])/).forEach((piece) => {
    if (/^\[[^[\]]*\]$/.test(piece)) {
      const inside = piece.slice(1, -1)
      const bar = inside.indexOf(IPA_CLOZE_SEPARATOR)
      parts.push({ type: 'blank', index: index++, word: bar < 0 ? '' : inside.slice(0, bar).trim(), answer: inside.slice(bar + 1).trim() })  // Django won't save a blank with no "|"
    }
    else if (piece) parts.push({ type: 'text', text: piece })
  })
  return parts
}

// What can be a button above the blanks (Django's api/ipa_cloze.symbol_buttons): IPA symbols typed as
// is ("ɪ") and the multi-letter shorthand ("ee", "sh"…), each typing its own text, with the IPA it
// stands for (a hover hint). Empty if Django can't be asked.
export interface IpaButtons { buttons: string[]; ipa: Record<string, string> }

export const fetchIpaSymbolButtons = (): Promise<IpaButtons> =>
  api.get('/api/ipa_cloze/symbols/').then((res) => res.data as IpaButtons).catch(() => ({ buttons: [], ipa: {} }))
