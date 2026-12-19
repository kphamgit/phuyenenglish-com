import { useImperativeHandle, useState } from 'react'
import { AzureButton} from '../shared/AzureButton';
import { type ChildRef } from '../TakeQuiz';
import { buttonSelectChoices } from './buttonSelectChoices';

interface Props {
    content: string | undefined;
    ref: React.Ref<ChildRef>;
  }

export const ButtonSelect = ({ content, ref }: Props) => {
  const [answer, setAnswer] = useState<string | undefined>()
  const labels = content === undefined ? undefined : buttonSelectChoices(content)

  const getAnswer = () => {
    return answer
  }

  const handleClick = (selected_text: string) => {
    setAnswer(selected_text)

  }
  useImperativeHandle(ref, () => ({
    getAnswer,
  }));

  return (
    <>
      <ul className='flex flex-row gap-3'>
        {labels?.map((label, index) =>
          <AzureButton key={index} button_text={label} parentFunc={handleClick}
            selected={answer === label} dimmed={answer !== undefined && answer !== label} />
        )}
      </ul>
    </>
  )
}
