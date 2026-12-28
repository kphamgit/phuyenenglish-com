import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

interface Assignment {
    assignment_id: number;
    quiz_id: number;
    quiz_name: string;
    unit_name: string;
    category_id: number;
    assigned_at: string;
}

interface AssignmentModalProps {
    assignments: Assignment[];
    onClose: () => void;
}

function AssignmentModal({ assignments, onClose }: AssignmentModalProps) {
    const navigate = useNavigate();

    useEffect(() => {
        console.log("********** AssignmentModal: Received assignments:", assignments);
    }, [assignments]);

    const handleStart = (categoryId: number, quizId: number) => {
        onClose();
        const url = `/categories/${categoryId}/take_quiz/${quizId}`;    
        console.log("AssignmentModal: Navigating to quiz with URL:", url);
        navigate(url);
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="relative bg-white rounded-lg p-6 max-w-md w-full mx-4 shadow-xl">
                <button
                    className="absolute top-2 right-2 w-8 h-8 flex items-center justify-center rounded-full text-2xl leading-none text-gray-500 hover:bg-gray-200 hover:text-gray-800"
                    onClick={onClose}
                    aria-label="Close"
                    title="Close"
                >
                    ×
                </button>
                <h2 className="text-xl font-bold mb-4 pr-8">Pending Assignments</h2>
                <p className="text-gray-600 mb-4">You have the following assignments waiting:</p>
                <ul className="space-y-3">
                    {assignments.map((a) => (
                        <li key={a.assignment_id} className="flex items-center justify-between border rounded-md p-3">
                            <span className="font-medium">{a.unit_name} — {a.quiz_name}</span>
                            <button
                                className="px-3 py-1 bg-blue-500 text-white rounded-md hover:bg-blue-600"
                                onClick={() => handleStart(a.category_id, a.quiz_id)}
                            >
                                Start
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}

export default AssignmentModal;
