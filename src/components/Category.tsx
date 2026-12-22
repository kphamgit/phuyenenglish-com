import "../styles/Note.css"
//import type { CategoryProps } from "./Category";
import { useNavigate, useParams } from 'react-router-dom';
import api from "../api";
import { useEffect, useState } from "react";
import ReadingDisplay from "./ReadingDisplay";

interface UnitProps {
    id: number,
    name: string,
    unit_number: number,
    quizzes?: QuizProps[]
}

interface QuizProps {
    id: number,
    name: string,
    quiz_number: number,
    video_url?: string,
    reading?: string | null,
    description?: string | null,
    purpose?: string,   // "practice": answered until right, on its own page (TakePractice)
    video_segments? : any[]
}

function Category() {
    const params = useParams<{ category_id: string }>();
    const [units, setUnits] = useState<UnitProps[]>([]);
    const [id, setId] = useState<number>(0);

    const navigate = useNavigate();


    // student_staff users get a "?" button next to each quiz that shows its description.
    const [isStudentStaff, setIsStudentStaff] = useState(false);
    const [descriptionQuiz, setDescriptionQuiz] = useState<QuizProps | null>(null);

    useEffect(() => {
        api.get("/api/me/")
            .then((res) => setIsStudentStaff(!!res.data.student_staff))
            .catch(() => setIsStudentStaff(false));
    }, []);

    useEffect(() => {
       if (params.category_id) {
           setId(parseInt(params.category_id));
       }
    }, [params.category_id]);

    useEffect(() => {
        if (id !== 0) {
            //console.log("Fetching units for category id:", id);
            getUnits();
        }
    }, [id]);

    const getUnits = () => {
        //alert("Getting units for category id:");
        
        api
            .get(`/api/categories/${id}/units/`)
            .then((res) => res.data)
            .then((data) => {
                setUnits(data);
               
            })
            .catch((err) => alert(err));
            
    };

    const take_quiz = (quiz: QuizProps) => {
        const api_url = `/categories/${id}/take_quiz/${quiz.id}`
        console.log("Take quiz, navigating to:", api_url);
        navigate(api_url)
    }

    const take_video_quiz = (quiz: QuizProps) => {
        console.log("Taking video quiz:", quiz);
        const api_url = `/categories/${id}/take_video_quiz/${quiz.id}`
        navigate(api_url, {state: {quiz_id: quiz.id, video_url : quiz.video_url, video_segments: quiz.video_segments}})
    }

    // Student reads the quiz's reading passage first, then continues to the questions.
    const take_reading_quiz = (quiz: QuizProps) => {
        navigate(`/categories/${id}/take_reading_quiz/${quiz.id}`)
    }

    // True when the reading field has real content (ignores an empty <p></p> / whitespace,
    // but counts a reading that only has an image).
    const hasReading = (html?: string | null) => {
        if (!html) return false;
        if (/<img/i.test(html)) return true;
        return html.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, '').trim().length > 0;
    }

    // Clicking a quiz name opens the right experience for its type:
    // video quiz -> video; else a quiz with a reading -> reading; else the normal quiz.
    const open_quiz = (quiz: QuizProps) => {
        if (quiz.purpose === 'practice') {
            navigate(`/categories/${id}/take_practice/${quiz.id}`);
        } else if (quiz.video_url) {
            take_video_quiz(quiz);
        } else if (hasReading(quiz.reading)) {
            take_reading_quiz(quiz);
        } else {
            take_quiz(quiz);
        }
    }

    return (
        // The units and their quizzes, in a box centered in the level's panel, under a "‹ Back".
        <div className="flex justify-center p-6">
        <div className="flex w-full max-w-3xl flex-col">
        {/* Back to the level page (the level tab stays selected). */}
        <button type="button" onClick={() => navigate("/")}
            className="mb-2 self-start rounded-lg bg-[#40e0d0] px-3 py-1.5 text-sm font-semibold text-gray-900 shadow transition hover:bg-[#2cc5b6] active:scale-95">
            ‹ Back
        </button>
        <div className="flex w-full flex-col rounded-lg bg-amber-100 p-8 shadow">
            {
                units.map((unit) => {
                    // A unit holds either practices or quizzes. A practice unit's name is a link to
                    // its first practice (lowest number); its practices aren't listed.
                    const firstPractice = (unit.quizzes ?? [])
                        .filter((quiz) => quiz.purpose === 'practice')
                        .sort((a, b) => a.quiz_number - b.quiz_number)[0];
                    const quizzes = (unit.quizzes ?? []).filter((quiz) => quiz.purpose !== 'practice');
                    return (
                    <div key={unit.id}>
                        <p className="px-3 my-1 text-blue-500 text-lg">Unit {unit.unit_number}.{' '}
                            {firstPractice ? (
                                <button className="underline hover:text-blue-800" title="Start the practice"
                                    onClick={() => open_quiz(firstPractice)}>
                                    {unit.name}
                                </button>
                            ) : <span>{unit.name}</span>}
                        </p>
                        
                        {
                            quizzes.map((quiz) => (
                                <div key={quiz.id} className="px-6 my-1">
                                    <span>{quiz.quiz_number}.</span>

                                    <button className=' px-2 rounded-md hover:underline' onClick={() => open_quiz(quiz)}>
                                        {quiz.name}
                                    </button>
                                    { isStudentStaff &&
                                        <button
                                            className="ml-1 px-1.5 rounded bg-green-200 text-blue-700 hover:bg-green-300"
                                            title="Show quiz description"
                                            onClick={() => setDescriptionQuiz(quiz)}
                                        >
                                            ?
                                        </button>
                                    }
                                </div>
                            ))
                        }
                    </div>
                    );
                })
            }

        </div>
        </div>
            {/* student_staff: quiz description */}
            {descriptionQuiz && (
                <div
                    className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
                    onClick={() => setDescriptionQuiz(null)}
                >
                    <div
                        className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between p-4 border-b">
                            <h2 className="text-lg font-bold text-gray-800">{descriptionQuiz.name}</h2>
                            <button
                                className="px-3 py-1 rounded-md bg-gray-200 hover:bg-gray-300 text-gray-700"
                                onClick={() => setDescriptionQuiz(null)}
                            >
                                Close
                            </button>
                        </div>
                        <div className="overflow-auto p-4 whitespace-pre-wrap text-gray-800">
                            {descriptionQuiz.description?.trim()
                                ? <ReadingDisplay html={descriptionQuiz.description} />
                                : <span className="text-gray-500 italic">This quiz has no description.</span>}
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
}

export default Category