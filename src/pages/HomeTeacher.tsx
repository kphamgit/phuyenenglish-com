import { useCallback, useRef, useState } from "react";
import "../styles/Home.css"

import { useNavigate } from "react-router-dom";

import TeacherGroupPanels from "./TeacherGroupPanels";
//import type { WebSocketMessageProps } from "../components/shared/types";
import { type TeacherControlRefProps } from "./TeacherControlPanel";
import ScoreBoard from "./ScoreBoard";
import DictionaryLookup from "../components/DictionaryLookup";
import TeacherUtils from "../components/TeacherUtils";
import Shadowing from "../components/Shadowing";
import PhonicsPanel from "../components/phonics/PhonicsPanel";
import ComparePhonicsIpa from "../components/phonics/ComparePhonicsIpa";
import IpaPanel from "../components/ipa/IpaPanel";
import AzurePronunciationPanel from "../components/azurePronunciation/AzurePronunciationPanel";
import TeacherPlayground from "../components/TeacherPlayground";

type TeacherTab = "control" | "playground" | "utils" | "shadowing" | "phonics" | "ipa" | "azure_pronunciation" | "compare_phonics_ipa";

function HomeTeacher() {

    const teacherControlPanelRef = useRef<TeacherControlRefProps>(null);
    const [activeTab, setActiveTab] = useState<TeacherTab>("control");
    const navigate = useNavigate();
    // Students' recordings that arrived while the Playground tab wasn't open (the tab's badge).
    const [newVoices, setNewVoices] = useState(0);
    if (activeTab === "playground" && newVoices > 0) setNewVoices(0);
    const noteNewVoice = useCallback(() => setNewVoices((n) => n + 1), []);

    const tabClass = (tab: TeacherTab) =>
        `px-4 py-2 rounded-t-md font-medium ${
            activeTab === tab
                ? "bg-blue-300 text-blue-900"
                : "bg-gray-200 text-gray-600 hover:bg-gray-300"
        }`;

    return (

        <div className="grid grid-cols-[1fr_calc((100%_-_1rem)/3_-_50px)] gap-4">
            {/* Right column (ScoreBoard): a third of the width minus 50px; the left column takes the rest.
                The teacher's chat box (ChatPage) is sized to fit inside it: keep the two in step. */}

            <div className="bg-blue-300 col-span-1">
                {/* Tabs */}
                <div className="flex flex-wrap items-center gap-1 px-2 pt-2">
                    <button
                        className={tabClass("control")}
                        onClick={() => { setActiveTab("control"); navigate("/"); }}
                    >
                        Control Panel
                    </button>
                    <button className={tabClass("playground")} onClick={() => setActiveTab("playground")}>
                        Playground
                        {newVoices > 0 && (
                            <span className="ml-1 rounded-full bg-red-600 px-1.5 text-xs text-white" aria-label={`${newVoices} new recordings`}>
                                {newVoices}
                            </span>
                        )}
                    </button>
                    <button className={tabClass("utils")} onClick={() => setActiveTab("utils")}>
                        Utils
                    </button>
                    <button className={tabClass("shadowing")} onClick={() => setActiveTab("shadowing")}>
                        Speaking
                    </button>
                    <button className={tabClass("phonics")} onClick={() => setActiveTab("phonics")}>
                        Phonics
                    </button>
                    <button className={tabClass("ipa")} onClick={() => setActiveTab("ipa")}>
                        IPA Training
                    </button>
                    <button className={tabClass("azure_pronunciation")} onClick={() => setActiveTab("azure_pronunciation")}>
                        Azure Pronunciation Check
                    </button>
                    <button className={tabClass("compare_phonics_ipa")} onClick={() => setActiveTab("compare_phonics_ipa")}>
                        Compare Phonics/IPA
                    </button>
                    <div className="ml-auto pb-2">
                        <DictionaryLookup mode="teacher" />
                    </div>
                </div>

                {/* Tab content */}
                {activeTab === "control" ? (
                    <div className="mt-[30px] *:mt-0"><TeacherGroupPanels ref={teacherControlPanelRef} /></div>
                ) : activeTab === "utils" ? (
                    <TeacherUtils />
                ) : activeTab === "phonics" ? (
                    <PhonicsPanel />
                ) : activeTab === "ipa" ? (
                    <IpaPanel />
                ) : activeTab === "compare_phonics_ipa" ? (
                    <ComparePhonicsIpa />
                ) : null}
                {/* Kept mounted (only hidden) so students' recordings arriving meanwhile aren't missed. */}
                <div className={activeTab === "playground" ? "" : "hidden"}>
                    <TeacherPlayground onNew={noteNewVoice} />
                </div>
                {/* Kept mounted (only hidden) so a sentence, its reference audio and test recordings
                    survive switching tabs. */}
                <div className={activeTab === "shadowing" ? "mt-[30px]" : "hidden"}>
                    <Shadowing />
                </div>
                {/* Kept mounted (only hidden) so reference text, recording and Azure scores survive switching tabs. */}
                <div className={activeTab === "azure_pronunciation" ? "" : "hidden"}>
                    <AzurePronunciationPanel />
                </div>
            </div>
            <div className="bg-green-300 col-span-1">
                <ScoreBoard
                    my_row={null}
                    onUserNameClick={(userName, questionNumber) => teacherControlPanelRef.current?.send_question_to_user(userName, questionNumber)}
                />
            </div>
        </div>
    );
}

export default HomeTeacher;


/*
    <div className="bg-green-300 col-span-1">
                <ScoreBoard myLiveScore={{question_number: undefined, score: undefined, total_score: undefined}} />
            </div>
*/
