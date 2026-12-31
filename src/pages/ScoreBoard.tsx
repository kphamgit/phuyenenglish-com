import { useSelector } from 'react-redux';
import type { RootState } from '../redux/store';
import { useWebSocket } from '../components/context/WebSocketContext';
import { useEffect } from 'react';
import type { WebSocketMessageProps } from '../components/shared/types';
import { useUserConnections } from '../components/context/UserConnectionsContext';
import { type UserRowProps } from '../components/context/UserConnectionsContext';
import { FaSpinner } from 'react-icons/fa';
import { inGroup, useGroupMembers } from '../components/shared/useGroupMembers';

// Animated "working on it" indicator: three dots bouncing in sequence.
function WorkingDots() {
  return (
    <span className="inline-flex items-center gap-1 ml-2" title="Working on the question...">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-blue-700 animate-bounce"
          style={{ animationDelay: `${i * 0.15}s` }}
        />
      ))}
    </span>
  );
}

function StudentScoreRow({ user, onNameClick }: { user: UserRowProps; onNameClick?: () => void }) {
  return (
    <div className='flex flex-row justify-start mb-2 items-center bg-amber-300 px-2'>
      {onNameClick ? (
        // Teacher view: the username is clickable.
        <button
          onClick={onNameClick}
          className="text-blue-800 font-medium underline hover:text-blue-600 cursor-pointer"
        >
          {user.name}
        </button>
      ) : (
        <div>{user.name}</div>
      )}
      {/* Video live quiz: done watching the segment, ready for its questions. */}
      {user.ready_for_question && (
        <span className="ml-1 font-bold text-green-700" title="Finished watching: ready for questions">✓</span>
      )}
      {user.live_question_number !== undefined && (
        <>
          <div className={`${user.live_score === undefined ? "bg-amber-600" : "bg-green-600"} py-0 ml-1 px-2 rounded-full text-md text-white`}>
            {user.live_question_number}
          </div>
          {/* Student has a question but hasn't been scored yet — show a "working on it" animation. */}
          {user.live_score === undefined && <WorkingDots />}
          <div className='flex flex-row justify-center items-center ml-2'>
            <div className='mx-2'>Score:</div>
            <div>
              {user.live_score === undefined
                ? <FaSpinner className="animate-spin text-blue-200" size={17} />
                : <span className="ml-2">{user.live_score}</span>
              }
            </div>
          </div>
          {user.live_total_score !== undefined && user.live_total_score !== 999 && (
            <div className='flex flex-row justify-center items-center ml-2'>
              <div className='p-1 mx-2'>Total:</div>
              <span className="ml-2">{user.live_total_score}</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}

interface ScoreBoardProps {
    my_row: UserRowProps | null; // Expecting an array of UserRowProps
    // teacher only: called when a username is clicked, with the student's next question number
    onUserNameClick?: (userName: string, questionNumber: number) => void;
  }

  const ScoreBoard: React.FC<ScoreBoardProps> = ({ my_row, onUserNameClick}) => {
//function ScoreBoard( {name: string, live_question_number: number, live_score: number,  live_total_score: number }) : UserRowProps{
    const { name: myName } = useSelector((state: RootState) => state.user);
    //const connectedUsersInReduxStore = useSelector((state: RootState) => state.connectedUsers.list);
    const {eventEmitter} = useWebSocket();

    //const [userRows, setUserRows] = useState<UserRowProps[]>([]);
     const {userRows, setUserRows} = useUserConnections();
    // A student sees only the students in their own group; the teacher's board (the one with
    // clickable names, in HomeTeacher) shows everyone.
    const groupMembers = useGroupMembers(!onUserNameClick);

    
    //const [quizName, setQuizName] = useState<string>("");

    // Teacher clicked a student's username: increment that student's live_question_number by 1
    // and forward the resulting number to the parent (which sends it via TeacherControlPanel).
    const handleUserNameClick = (user: UserRowProps) => {
        const nextQuestionNumber = (user.live_question_number ?? 0) + 1;
        console.log(`ScoreBoard: ${user.name} clicked -> sending question number ${nextQuestionNumber}`);
        onUserNameClick?.(user.name, nextQuestionNumber);
    };

 useEffect(() => {
    console.log("ScoreBoard: useEffect my_row:", my_row);
    // update myTotalScore whenever my_row.live_total_score changes
    if (my_row) {
        console.log("ScoreBoard: my_row is not null, my score is:", my_row.live_score);
    }
 }, [my_row]);

  useEffect(() => {
      const handleMessage = (data: WebSocketMessageProps) => {
        //console.log("ScoreBoard: handleMessage called with data:", data);
        if (data.message_type === "live_question_retrieved") {
            //console.log("ScoreBoard: Received live_question_retrieved message from server for user:", data.user_name, " content:", data.content);
            // update question number in score board
            const sender = data.user_name;
            //console.log("ScoreBoard: live_question_retrieved updating live question number for user:", sender, " to ", data.content);
            
            setUserRows((prevRows) => prevRows.map((row) => {
                if (row.name === sender) {
                    // reset live score and clear the previous answer when a new question is retrieved
                    return { ...row, live_question_number: Number(data.content), live_score: undefined, live_user_answer: undefined };
                }
                return row;
            }));


        }
        else if (data.message_type === "student_acknowleged_live_question_number") {
            //console.log("ScoreBoard: Received student_acknowleged_live_question_number message from server for user:", data.user_name, " question number:", data.message);
            // update question number in redux store for that user
            const sender = data.user_name;

            setUserRows((prevRows) => prevRows.map((row) => {
                if (row.name === sender) {
                    return { ...row, live_question_number: Number(data.content), live_score: undefined }; // reset live score and total score when question number is updated
                }
                return row;
            }));
            

            //dispatch(updateLiveQuestionNumber({name: sender, question_number: data.content}));
        }
         else if (data.message_type === "live_score") {
            console.log("ScoreBoard: live_score received. Data:", data);
            /*
{
    "message_type": "live_score",
    "content": {
        "score": 5,
        "live_total_score": 5
    },
    "user_name": "student1",
    "user_answer": "  are"
}
            */

            const sender = data.user_name;
            
            setUserRows((prevRows) => prevRows.map((row) => {
                if (row.name === sender) {
                    console.log("ScoreBoard: Updating live score for user:", sender, " to ", data.content.score, " and live total score to ", data.content.live_total_score, " with user answer:", data.content.live_user_answer);
                    return { ...row, live_score: Number(data.content.score), live_total_score: data.content.live_total_score, live_user_answer: data.content.live_user_answer };
                }
                return row;
            }));
           
        }
        else if (data.message_type === "student_ready_for_question") {
            // A student finished watching the video segment (true) or got a new one (false).
            const sender = data.user_name;
            const ready = data.content === true;
            setUserRows((prevRows) => prevRows.map((row) => row.name === sender ? { ...row, ready_for_question: ready } : row));
        }
        else if (data.message_type === "live_quiz_terminated") {
            //console.log("ScoreBoard: Received live_quiz_terminated message from server.");
            // Quiz ended: clear every scoreboard field so each row shows only the name. When it was
            // one group's quiz, only that group's rows: the other groups' quizzes go on.
            const ended = data.target_users ? new Set(data.target_users) : null;
            setUserRows((prevRows) => prevRows.map((row) => ended && !ended.has(row.name) ? row : ({
                ...row,
                live_score: undefined,
                live_total_score: undefined,
                live_question_number: undefined,
                live_user_answer: undefined,
                ready_for_question: undefined,
            })));
        }
      }
      // Subscribe to the "message" event
      eventEmitter?.on("message", handleMessage);
      // Cleanup the event listener on unmount
      return () => {
        eventEmitter?.off("message", handleMessage);
      };
    }, [eventEmitter]); // Only include eventEmitter in the dependency array

    return (
        <>
        {my_row && <StudentScoreRow user={my_row} />}
       
            <div className="bg-blue-200 p-0 mt-10 mb-2 flex-1 min-h-0 overflow-y-auto">
                { userRows && userRows.length > 0 &&
                    [...inGroup(userRows, groupMembers)]
                    .sort((a, b) => (b.live_total_score ?? -1) - (a.live_total_score ?? -1))
                    .map((user, index) => (
                        user.name !== "teacher" && user.name !== "admin" ) && (
                            <>
                            <StudentScoreRow
                                key={index}
                                user={user}
                                onNameClick={myName === "teacher" ? () => handleUserNameClick(user) : undefined}
                            />
                            { myName === "teacher" && user.live_user_answer !== undefined &&
                                <div className='flex flex-row justify-center items-center ml-2'>
                                    <div>
                                        <span className="ml-2">{user.live_user_answer}</span>

                                    </div>

                                 </div>
                            }
                            </>
                        
                        
                    ))
                }
                   
            </div>
        </>
    )
}

export default ScoreBoard

/*
     
                     <div className='flex flex-row justify-start mb-2 items-center bg-cyan-300 px-2'>
                            <div
                                className={`text-red-900 font-bold `}
                            >
                                {name}
                            </div>
                            {myLiveScore.question_number !== undefined &&
                                <>
                                    <div
                                        className={`${myLiveScore.score === undefined ? "bg-amber-600" : "bg-green-600"
                                            } py-0 ml-1 px-2 rounded-full text-md text-white`}
                                    >{myLiveScore.question_number}
                                    </div>

                                    <div className='flex flex-row justify-center items-center ml-2'>
                                        <div className='mx-2'>Score:</div>
                                        <div>
                                            {myLiveScore.score === undefined ?

                                                <FaSpinner className="animate-spin text-blue-500" size={17} />
                                                :
                                                <span className="ml-2">{myLiveScore.score}</span>
                                            }
                                        </div>
                                    </div>
                                </>
                            }
                            {myLiveScore.total_score !== undefined && myLiveScore.total_score !== 999 &&
                                <div className='flex flex-row justify-center items-center ml-2'>
                                    
                                    <div className='p-1 mx-2'>Total:</div>
                                    <div>
                                        <span className="ml-2">{myLiveScore.total_score}</span>

                                    </div>

                                </div>
                            }

                        </div>
  
*/


