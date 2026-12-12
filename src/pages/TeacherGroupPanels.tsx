import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import api from "../api";
import { NO_GROUP, useUserConnections } from "../components/context/UserConnectionsContext";
import TeacherControlPanel, { type TeacherControlRefProps } from "./TeacherControlPanel";

// The teacher's control panel with a tab per group (the teacher app's Groups tab manages them) and
// one for the students without a group. Each tab is a TeacherControlPanel of its own, so each group
// can have its own live quiz at the same time; what's sent from a tab (quiz, questions, images,
// videos, text) and the teacher's chat go to that group only.

interface Group { id: number; name: string; group_number: number }
interface User { username: string; group: number | null }

const keyOf = (user: User | undefined) => (user?.group != null ? String(user.group) : NO_GROUP);

export default function TeacherGroupPanels({ ref }: { ref: React.Ref<TeacherControlRefProps> }) {
    const { userRows, groupsVersion, liveQuizzes, teacherGroup, setTeacherGroup } = useUserConnections();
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

    const tabs = groups === null ? [] : [
        ...groups.map((g) => ({
            key: String(g.id),
            label: g.name === `Group ${g.group_number}` ? g.name : `Group ${g.group_number} (${g.name})`,
        })),
        { key: NO_GROUP, label: "No group" },
    ];
    const open = tabs.find((t) => t.key === teacherGroup?.key) ?? tabs[0];

    // The open tab is also the group the chat goes to.
    const openKey = open?.key;
    const openLabel = open?.label;
    useEffect(() => {
        if (openKey && openLabel) setTeacherGroup({ key: openKey, label: openLabel });
    }, [openKey, openLabel, setTeacherGroup]);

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
            <div role="tablist" aria-label="Group to send to" className="flex flex-wrap gap-1 border-b-2 border-green-600">
                {tabs.map((t) => {
                    const selected = t.key === openKey;
                    const online = userRows.filter((r) => r.name !== "teacher" &&
                        keyOf(users?.find((u) => u.username === r.name)) === t.key).length;
                    return (
                        <button key={t.key} type="button" role="tab" aria-selected={selected}
                            onClick={() => setTeacherGroup(t)}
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
