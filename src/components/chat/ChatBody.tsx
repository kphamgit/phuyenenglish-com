import { useRef, useEffect } from 'react';
//import { MessageProps } from './ChatPage';
import { type ChatProps } from './ChatPage';


const ChatBody = (props: { messages: ChatProps[] }) => {

    const messagesEndRef = useRef<null | HTMLDivElement>(null);
    const scrollToBottom = () => {
      messagesEndRef.current?.scrollIntoView({ block: 'nearest', inline: 'start'  })
    }

  useEffect(() => {
    //console.log("ChatBody: messages updated=", props.messages)
    scrollToBottom()
  }, [props.messages])

  // {{console.log("message in ChatBody=", message)}}
  return (
    <>
      {/*This shows messages sent from you*/}
      <div className='m-1 h-40 bg-bgColor2 text-textColor2 overflow-scroll'>
      <div>
        {props.messages.map((message, index) => (
           <div key={index} className='m-1'>
                <p>{message.user_name}: {message.text}</p>
           </div>
        ))}
        {/* Scroll anchor — kept at the very bottom so the newest message is visible */}
        <div ref={messagesEndRef} />
      </div>
      </div>
    </>
  );
};

export default ChatBody
