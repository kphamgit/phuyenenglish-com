
import { useEffect, useImperativeHandle, useState } from 'react';
import ChatBody from './ChatBody';
import { useWebSocket } from '../context/WebSocketContext';
import { useSelector } from 'react-redux';
import { FaAngleDoubleRight } from 'react-icons/fa';
import { useUserConnections } from '../context/UserConnectionsContext';
import { groupTargets, type Group } from '../shared/groups';
import api from '../../api';
import type { WebSocketMessageProps } from '../shared/types';
//import type { WebSocketMessageProps } from '../shared/types';
//import type { RootState } from '../../redux/store';
//import type { WebSocketMessageProps } from '../shared/types';

//import { useAppSelector } from '../../redux/store';
//import { v4 as uuidv4 } from "uuid";

export interface ChatPageRefProps {
  get_isChatOpen: () => boolean | undefined;
  toggle_chat: () => void | undefined;
}

export interface ChatPageProps {
    ref: React.Ref<ChatPageRefProps>;
    chat: ChatProps;
    onClose?: () => void; // collapse/close the chat window
  }

export interface ChatProps {
    id?: string; // server-assigned (ws-server) — used to skip a live message already in the history
    text?: string;
    user_name: string;
    audio_url?: string; // presigned S3 url of a recorded voice answer (for the teacher to replay)
    voice?: string; // SR prompts: the Neural2 voice chosen for TTS playback (so Play isn't random)
  }

// Vietnamese-specific letters (đ ă ơ ư, â ê ô, and every tone-marked vowel). English never uses
// these, so any match means the text contains Vietnamese — used to keep students chatting in English.
const VIETNAMESE_REGEX = /[À-ÃÈ-ÊÌÍÒ-ÕÙÚÝà-ãè-êìíò-õùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ]/;

    export const ChatPage = ({ ref, chat, onClose }: ChatPageProps) => {

    const [incomingMessages, setIncomingMessages] = useState<ChatProps[]>([]);

    //get user from redux store using useAppSelector
    //const user_name = useSelector((state: RootState) => state.name);
 
    const [isChatOpen, setIsChatOpen] = useState(true);

    const [outgoingMessage, setOutgoingMessage] = useState<string>('');

    // Inline error shown under the composer when a student tries to send non-English text.
    const [langError, setLangError] = useState<string | null>(null);


    const {websocketRef, eventEmitter} = useWebSocket();
    // The teacher picks who a message goes to: all groups or one.
    const { chatGroupKey, setChatGroupKey, groupsVersion } = useUserConnections();
    const [groups, setGroups] = useState<Group[] | null>(null); // null until loaded
    
    //const { name, isLoggedIn } = useSelector((state: { user: { name: string; isLoggedIn: boolean } }) => state.user);
    const { name } = useSelector((state: { user: { name: string; isLoggedIn: boolean } }) => state.user);

    useImperativeHandle(ref, () => ({

      get_isChatOpen: () => isChatOpen,
      toggle_chat: () => setIsChatOpen(!isChatOpen)
    }));
  
    // The chat box is unmounted when closed, so on every open ask the ws-server for the stored
    // conversation (it filters to what this user may see) and show that.
    useEffect(() => {
      const handleMessage = (data: WebSocketMessageProps) => {
        if (data.message_type !== "chat_history") return;
        const history: ChatProps[] = (data.content as WebSocketMessageProps[])
          // SR prompts from others are shown by HomeStudent, not the chat box (same as live chat)
          .filter((m) => m.user_name === name || !(m.content ?? '').toString().trim().startsWith("SR"))
          .map((m) => ({ id: m.id, text: m.content, user_name: m.user_name, audio_url: m.audio_url, voice: m.voice }));
        setIncomingMessages(history);
      };
      eventEmitter?.on("message", handleMessage);
      if (websocketRef.current?.readyState === WebSocket.OPEN) {
        websocketRef.current.send(JSON.stringify({ message_type: "GET_CHAT_HISTORY", user_name: name }));
      }
      return () => {
        eventEmitter?.off("message", handleMessage);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [eventEmitter]);

    useEffect(() => {
      if (chat.text) {
        const chatMessage: ChatProps = { text: chat.text, user_name: chat.user_name };
        // ignore messages from myself. 
        if (name === chatMessage.user_name) {
          return;
        }
        if (name !== "teacher" && chatMessage.user_name !== "teacher") {
          // students only accept messages from teacher, not from other students
          return;
        }

        setIncomingMessages((prevMessages) => {
          // already there (e.g. it came in with the history)
          if (chat.id && prevMessages.some((m) => m.id === chat.id)) return prevMessages;
          return [...prevMessages, chat]
          });

      }
    }, [chat])

    /*
    useEffect(() => {
      const handleMessage = (data: WebSocketMessageProps) => {
        //console.log("MessageControl: handleMessage called with data:", data);
        //if (data.message_type === "chat") {
       //console.log("*********** MessageControl: Received data from server:", data); 
        if (data.message_type === "chat") {
          // console.log('ChatPage: Received CHAT message from server:', data, "isChatOpen:", isChatOpen);

          const chat: ChatProps = { text: data.content, user_name: data.user_name };

          if (name === chat.user_name) { // ignore messages from myself. See sendChatMessage function.
            //console.log("ChatPage: Ignoring chat message from myself:", chat.user_name);
            return;
          }
          if (name !== "teacher" && chat.user_name !== "teacher") {
            // students only accept messages from teacher, not from other students
            return;
          }
          //console.log('ChatPage: adding chat message: ' + chat.text);
          setIncomingMessages((prevMessages) => {
          return [...prevMessages, chat]
          });

          }
      }
    

      // Subscribe to the "message" event
      eventEmitter?.on("message", handleMessage);
      // Cleanup the event listener on unmount
      return () => {
        eventEmitter?.off("message", handleMessage);
      };
    }, [eventEmitter]); // Only include eventEmitter in the dependency array
    */
    
    // Send an arbitrary piece of text as a chat message. `audioUrl` (optional) is the S3 link of a
    // recorded voice answer, so the teacher can replay it. `echoLocally` controls whether the sender
    // also sees the message in their own chat body.
    const sendText = (text: string, echoLocally: boolean = true, audioUrl?: string, voice?: string) => {
      if (!text || text.trim().length === 0) return;
      if (!websocketRef.current || websocketRef.current.readyState !== WebSocket.OPEN) {
        alert('ChatPage: WebSocket is not connected');
        return;
      }
      const messageToSend = {
        message_type: 'chat',
        content: text,
        user_name: name, // You can replace this with the actual user name from your state
        audio_url: audioUrl, // forwarded verbatim by the ws-server's general broadcast
        voice, // SR prompts carry the teacher's chosen Neural2 voice (also forwarded verbatim)
        target_group: isStudent ? undefined : chatGroupKey || undefined,
      };
      websocketRef.current.send(JSON.stringify(messageToSend));
      if (echoLocally) {
        setIncomingMessages((prevMessages) => [
          ...prevMessages,
          { text, user_name: name, audio_url: audioUrl, voice },
        ]);
      }
    };

    // Everyone who isn't the teacher is treated as a student.
    const isStudent = name !== "teacher";

    useEffect(() => {
      if (isStudent) return;
      api.get('/english/groups/')
        .then((res) => {
          const list = res.data as Group[];
          setGroups(list);
          // a group that was picked but has been deleted since: back to all groups
          setChatGroupKey((key) => groupTargets(list).some((t) => t.key === key) ? key : '');
        })
        .catch((err) => console.error('ChatPage: could not get the groups:', err));
    }, [isStudent, groupsVersion, setChatGroupKey]);

    // Reset the composer after a message is sent.
    const clearComposer = () => {
      setOutgoingMessage('');
    };

    const sendChatMessage = () => {
      // Students must chat in English; reject typed messages containing Vietnamese characters.
      // (The teacher is exempt. The recorded voice-answer flow now lives in HomeStudent, not here.)
      if (isStudent && VIETNAMESE_REGEX.test(outgoingMessage)) {
        setLangError("Please chat in English only — Vietnamese isn't allowed here.");
        return; // keep the text so the student can rewrite it
      }
      setLangError(null);
      sendText(outgoingMessage);
      clearComposer();
    };

    // The teacher's box stays inside HomeTeacher's right column (ScoreBoard): that column is
    // calc((100% - 1rem)/3 - 50px) of the page (keep the two in step), less the box's 15px right
    // offset and a 10px margin on its left, so 75px; at most 440px.
    return (
      <div
        className={`absolute bottom-[15px] right-[15px] bg-white shadow-lg border border-gray-300 rounded-lg ${isStudent ? 'w-[334px]' : 'w-[min(440px,calc((100%_-_1rem)/3_-_75px))]'} ${isStudent ? 'h-[268px]' : 'h-[340px]'} flex flex-col z-20`}
      >
          {/* Close arrow — sticks to the right edge of the chat window */}
          <button
            onClick={onClose}
            aria-label="Close chat"
            title="Close chat"
            className="absolute top-1 right-1 z-30 p-1 text-gray-500 hover:text-gray-800"
          >
            <FaAngleDoubleRight />
          </button>

          <>
            <div className="flex flex-col h-full">
              {/* Chat Body */}
              <div className="flex-1 overflow-y-auto p-4">
                <ChatBody messages={incomingMessages} />
              </div>

              {/* Composer: textarea + buttons */}
              <div className="p-2 border-t border-gray-300 bg-gray-100">
                <textarea
                  className="w-full bg-gray-200 text-black p-2 rounded-md text-sm resize-none"
                  rows={isStudent ? 2 : 3}
                  placeholder="Type your message…"
                  value={outgoingMessage}
                  onChange={(e) => { setOutgoingMessage(e.target.value); if (langError) setLangError(null); }}
                />
                {langError && (
                  <p className="mt-1 text-xs text-red-600">{langError}</p>
                )}
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <button
                    className="bg-blue-500 text-white px-3 py-1 rounded-md hover:bg-blue-600 text-sm"
                    onClick={sendChatMessage}
                  >
                    Send
                  </button>
                  {!isStudent && (
                    <select
                      aria-label="Send to"
                      title="Who this message goes to"
                      className="rounded-md border border-gray-400 bg-white px-2 py-1 text-sm text-black"
                      value={chatGroupKey}
                      onChange={(e) => setChatGroupKey(e.target.value)}
                    >
                      <option value="">All groups</option>
                      {/* The picked group while the list isn't there: never shown as "All groups". */}
                      {groups === null && chatGroupKey && <option value={chatGroupKey}>Selected group</option>}
                      {groupTargets(groups ?? []).map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                    </select>
                  )}
                </div>
              </div>
            </div>
          </>

      </div>
    );
  };
  
  export default ChatPage;

