import {type MouseEventHandler, useRef, useState} from 'react'
import { playWord } from '../shared/wordAudio'
//import { useAppDispatch } from '../../redux/store';
//import { MyProps } from './WordsSelect';
//import { setAnswerArray } from '../../redux/answerarray.js'
//import classNames from 'classnames';

interface WordSelectProps {
   // pair: MyProps //{word: string, next_word: string}
    group_id: number
    index: number              // the chip's position in the sentence
    pair: {word: string, next_word: string}
    addWordToAnswer: (index: number) => void
    removeWordFromAnswer: (index: number) => void
}

function WordSelect(props: WordSelectProps ) {
   // function WordSelect({pair: , addWordToAnswer, removeWordFromAnswer} ) {
    const [clickCount, setClickCount] = useState(0)
    const [oddClickCount, setOddClickCount] = useState<boolean>(false)
    const [isHovered, setIsHovered] = useState<boolean>(false);
 
   const handleMouseEnter:MouseEventHandler<HTMLSpanElement> = () => {
      setIsHovered(true);
   };
   const handleMouseLeave:MouseEventHandler<HTMLSpanElement> = () => {
      setIsHovered(false);
   };
   const spanRef = useRef<HTMLSpanElement>(null);

   let btnClass = 'btn m-0 px-2 rounded-md py-1 bg-gray-200  ';

   const btnClass1 = 'btn mx-0 px-0 py-1 rounded-md';

   const btnClass2 = 'btn mx-0 pl-1 pr-1 rounded-md ';
	
   if (props.pair.word === '.' || props.pair.word === '?') {
    btnClass = btnClass1; // Use btnClass1 if the word is a dot or question mark
  } 
  else if (props.pair.next_word === '.' || props.pair.next_word === '?') {
    btnClass = btnClass2; // Use btnClass2 if the next word is a dot or question mark (i.e, word is at end of sentence)
  }

  //else {
   // if (isHovered) btnClass += ' underline';
   // if (oddClickCount) btnClass += ' bg-blue-300';
 // }
 //useEffect(() => {
// console.log('props.group_id', props.group_id)
//}, [props.group_id])

    //if (props.group_id === 1) {
         if (isHovered) { 
            btnClass += ' underline';
         }
         if (oddClickCount) {
            btnClass = btnClass.replace('bg-gray-200', ''); // remove bg-gray-200
            btnClass += ' bg-blue-300'; // add bg-blue-300
         }
   //;}

    const handleClick: MouseEventHandler<HTMLSpanElement> = (event) => {
        
        const clicked_el = event.target as HTMLSpanElement
        //console.log("WORD SELECT clicked word =****",clicked_el.textContent,"***")
        const new_clickCount = clickCount + 1
        setClickCount(new_clickCount)
        
        if (clickCount%2 === 1) {
            setOddClickCount(false)
            props.removeWordFromAnswer(props.index)
        }
        else {
            setOddClickCount(true)
            props.addWordToAnswer(props.index)
            
        }
        // play the clicked word (Matilda, or the older Azure voice when she has none yet)
        playWord(clicked_el.textContent ?? '')
        
    }
    
    return (
        <>
           
            <span className={btnClass} 
                ref={spanRef}
                onClick={handleClick}
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
            >
              {props.pair.word}
            </span> 
            { ((props.pair.next_word !== '.') && (props.pair.next_word !== ',') 
            && (props.pair.next_word !== '!')  
             && (props.pair.next_word !== '?') )  
                && <span>&nbsp;</span>} 
        </>
    )
    
   
}

export default WordSelect
/*
<span className='bg-blue-400 hover:underline p-1' onClick={handleClick}

className={classNames(
                    'text-white',
                    !buttonDisabled && 'bg-green-600',
                    buttonDisabled && 'bg-red-700',
                    'rounded-t-md'
                )}

return (
        <>

            <span onClick={() => handleClick}
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
            >
                {pair.word}
            </span>
            {((pair.next_word !== '.') && (pair.next_word !== ',')
                && (pair.next_word !== '!')
                && (pair.next_word !== '?'))
                && <span>&nbsp;</span>}
        </>
    )
*/