import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import api from "../api";
import { NO_GROUP, useUserConnections } from "../components/context/UserConnectionsContext";
import { groupTargets, type Group } from "../components/shared/groups";
import TeacherControlPanel, { type TeacherControlRefProps } from "./TeacherControlPanel";

// The teacher's control panel with a tab per group (the teacher app's Groups tab manages them).
// Every student should be in a group; a "No group" tab shows up only while some student isn't, so
// they can still be reached. Each tab is a TeacherControlPanel of its own, so each group
// can have its own live quiz at the same time; what's sent from a tab (quiz, questions, images,
// videos, text) goes to that group only. (The chat box has its own choice of group.)

interface User { username: string; group: number | null; is_staff: boolean }

const keyOf = (user: User | undefined) => (user?.group != null ? String(user.group) : NO_GROUP);

export default function TeacherGroupPanels({ ref }: { ref: React.Ref<TeacherControlRefProps> }) {
    const { userRows, groupsVersion, liveQuizzes, teacherGroupKey, setTeacherGroupKey } = useUserConnections();
    const [groups, setGroups] = useState<Group[] | null>(null); // null until loaded
    const [users, setUsers] = useState<User[] | null>(null);
    const [error, setError] = useState(false);
    const panelRefs = useRef<Record<string, TeacherControlRefProps | null>>({});

    const load = useCallback(() => {
        Promise.all([api.get("/english/groups/"), api.get("/english/users/list")])
            .then(([g, u]) => { setGroups(g.data); setUsers(u.data); setError(false); })
            .catch((err) => { console.error("Error getting the groups:", err); setError(true); });
    }, []);

    // Asked again when someone comes online or leaves, or someone's group was changed.
    const onlineNames = userRows.map((u) => u.name).join("\n");
    useEffect(() => { load(); }, [load, onlineNames, groupsVersion]);

    const ungrouped = (users ?? []).filter((u) => u.group === null && !u.is_staff).map((u) => u.username);
    const tabs = groups === null ? [] : groupTargets(groups);
    if (groups !== null && (ungrouped.length > 0 || liveQuizzes[NO_GROUP])) tabs.push({ key: NO_GROUP, label: "⚠ No group" });
    const openKey = (tabs.find((t) => t.key === teacherGroupKey) ?? tabs[0])?.key;

    useImperativeHandle(ref, () => ({
        terminate_live_quiz: () => { if (openKey) panelRefs.current[openKey]?.terminate_live_quiz(); },
        // A click on a name in the scoreboard: the question is from that student's group's quiz.
        send_question_to_user: (userName, questionNumber) =>
            panelRefs.current[keyOf(users?.find((u) => u.username === userName))]?.send_question_to_user(userName, questionNumber),
    }));

    if (groups === null) {
        return (
            <div className="m-10">
                {error
                    ? <>Couldn't get the groups. <button className="underline" onClick={load}>Try again</button></>
                    : "Loading the groups…"}
            </div>
        );
    }

    return (
        <div className="m-10">
            {tabs.length === 0 && <p>There are no groups yet. Create one in the teacher app's Groups tab.</p>}
            {ungrouped.length > 0 && (
                <p className="mb-2 text-sm text-red-700">
                    Not in a group yet: {ungrouped.join(", ")}. Put them in one in the teacher app (Users → Edit).
                </p>
            )}
            <div role="tablist" aria-label="Group to send to" className="flex flex-wrap gap-1 border-b-2 border-green-600">
                {tabs.map((t) => {
                    const selected = t.key === openKey;
                    const online = userRows.filter((r) => r.name !== "teacher" &&
                        keyOf(users?.find((u) => u.username === r.name)) === t.key).length;
                    return (
                        <button key={t.key} type="button" role="tab" aria-selected={selected}
                            onClick={() => setTeacherGroupKey(t.key)}
                            className={`px-3 py-1 rounded-t-md font-medium ${selected
                                ? "bg-green-600 text-white" : "bg-gray-200 text-gray-700 hover:bg-gray-300"}`}>
                            {t.label} <span className="text-sm font-normal">· {online} online</span>
                            {liveQuizzes[t.key] && (
                                <span className="ml-2 rounded-full bg-red-600 px-2 text-sm text-white">quiz {liveQuizzes[t.key]}</span>
                            )}
                        </button>
                    );
                })}
            </div>
            {/* All kept mounted (only hidden), so each group's quiz and half-typed text stay. */}
            {tabs.map((t) => (
                <div key={t.key} role="tabpanel" className={t.key === openKey ? "*:mx-0 *:mt-4" : "hidden"}>
                    <TeacherControlPanel
                        ref={(panel) => { panelRefs.current[t.key] = panel; }}
                        groupKey={t.key}
                        members={users && new Set(users.filter((u) => keyOf(u) === t.key).map((u) => u.username))}
                        live_quiz_id={liveQuizzes[t.key] ?? null}
                    />
                </div>
            ))}
            <ToastContainer />
        </div>
    );
}
