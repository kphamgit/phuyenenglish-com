import { forwardRef, useImperativeHandle, useMemo, useState } from 'react'
import WordSelect from './WordSelect';
import { type ChildRef } from '../TakeQuiz';

interface Props {
    content: string | undefined;
  }

 
  export interface MyProps {group_id: number, word: string, next_word: string}

// "Hi, Tom." -> Hi / , / Tom / . (a final . , ? ! becomes a word of its own), each with the word
// after it ("" for the last); group_id alternates 0, 1, 0...
function wordPairs(content: string | undefined): MyProps[] {
    const my_arr: string[] = []
    content?.split(' ').forEach( word => {
        if(word.indexOf('.') >= 0 ) {
                my_arr.push(word.slice(0, -1))
                my_arr.push('.')
        }
        else if (word.indexOf(',') >= 0) {
            my_arr.push(word.slice(0, -1))
            my_arr.push(',')
        }
        else if (word.indexOf('?') >= 0) {
            my_arr.push(word.slice(0, -1))
            my_arr.push('?')
        }
        else if (word.indexOf('!') >= 0) {
            my_arr.push(word.slice(0, -1))
            my_arr.push('!')
        }
        else {
                my_arr.push(word)
        }
    })
    return my_arr.map((word, i) => ({
        group_id: (i % 2 === 0) ? 0 : 1,
        word,
        next_word: i < my_arr.length - 1 ? my_arr[i + 1] : '',
    }))
}

export const WordsSelect = forwardRef<ChildRef, Props>((props, ref) => {
   
    // The sentence's words, each with the word after it (for the spacing before punctuation).
    const words = useMemo(() => wordPairs(props.content), [props.content])
    // The selected chips by position, in the order they were clicked: by position, not by text,
    // so unselecting one of two equal words (the second "a") removes that one, not the first.
    const [selected, setSelected] = useState<number[]>([])

    function addWordToAnswer(index: number) {
        setSelected((prev) => [...prev, index])
     }

     function removeWordFromAnswer(index: number) {
        setSelected((prev) => prev.filter((i) => i !== index))
     }

     const getAnswer = () => {
        return selected.map((i) => words[i].word).join('/')
     }

     useImperativeHandle(ref, () => ({
        getAnswer,
      }));

    // One block, so the words flow as a sentence: QuestionInput centres each question in a
    // column, which would put loose words (a fragment) one per line.
    return (
        <div className="leading-loose">
            {
                words.map((pair, index) => {
                    return <WordSelect key = {index} index={index} group_id={pair.group_id} pair ={pair} addWordToAnswer={addWordToAnswer} removeWordFromAnswer={removeWordFromAnswer} />
                })
            }
        </div>
    )
})
