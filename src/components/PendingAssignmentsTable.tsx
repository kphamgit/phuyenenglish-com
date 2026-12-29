import { useState } from "react";
import type { PendingAssignment } from "../redux/pendingAssignmentsSlice";
import type { LevelProps } from "./Level";

// Right of Learn's panel: the quizzes the teacher assigned that the student still has to do, newest
// first, each as its path, the path the student follows to find it: the level, then on the lines
// below, each indented more than the one above, the category, the unit and "Quiz <number>: <name>".
// The newest is bold and shown whole; each of the others is an accordion titled by its level, which
// the student may open for the rest of its path. For information only: the student opens them from Learn, not from here.
export default function PendingAssignmentsTable({ assignments, levels }: { assignments: PendingAssignment[]; levels: LevelProps[] }) {
    // The older assignments the student opened.
    const [openIds, setOpenIds] = useState<number[]>([]);
    const toggle = (id: number) => setOpenIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    const newestFirst = [...assignments].sort((a, b) => (a.assigned_at < b.assigned_at ? 1 : a.assigned_at > b.assigned_at ? -1 : 0));
    const pathOf = (a: PendingAssignment) => {
        const level = levels.find((l) => l.categories?.some((c) => c.id === a.category_id));
        const category = level?.categories.find((c) => c.id === a.category_id);
        // The quiz's line: "Quiz <number>" in amber, then its name.
        const quiz = a.quiz_number !== undefined
            ? <><span className="text-amber-600">Quiz {a.quiz_number}:</span> {a.quiz_name}</>
            : a.quiz_name;
        return [level?.name, category?.name, a.unit_name, quiz].filter((part) => !!part);
    };
    return (
        <aside aria-label="Pending assignments" className="w-80 shrink-0 self-start rounded-lg bg-white p-3 shadow">
            <table className="w-full text-left text-sm">
                <caption className="mb-2 text-left font-semibold text-red-700">
                    <span className="text-red-600">★</span> Pending Assignments ({assignments.length})
                </caption>
                <tbody>
                    {newestFirst.map((a, i) => {
                        // The latest: its level, then the rest of its path. The others: their accordion's
                        // title is the level and category ("Level 1, Grammar"), then the unit and quiz.
                        const path = pathOf(a);
                        const titleParts = i === 0 ? 1 : 2;
                        const title = path.slice(0, titleParts).map((part, k) => <span key={k}>{k > 0 && ", "}{part}</span>);
                        const rest = path.slice(titleParts);
                        // The others: an accordion each, titled by its level; open, the rest of its path.
                        const folded = i > 0 && !openIds.includes(a.assignment_id);
                        return (
                            <tr key={a.assignment_id} className="border-t border-gray-200 align-top">
                                <td className="w-0 whitespace-nowrap py-1.5 pr-1 text-gray-500">{i + 1}.</td>
                                <td className={`py-1.5 text-gray-800 ${i === 0 ? "font-bold" : ""}`}>
                                    {i === 0 ? <div>{title}</div> : (
                                        <button type="button" onClick={() => toggle(a.assignment_id)} aria-expanded={!folded}
                                            className="flex w-full items-center gap-1 rounded text-left hover:bg-gray-100">
                                            <span className={`inline-block text-gray-500 transition-transform ${folded ? "" : "rotate-90"}`}>▸</span>
                                            {title}{folded && ",..."}
                                        </button>
                                    )}
                                    {!folded && rest.map((part, depth) => (
                                        <div key={depth} style={{ paddingLeft: `${depth + 1}rem` }}>{part}</div>
                                    ))}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </aside>
    );
}
