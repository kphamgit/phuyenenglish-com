import { useState, useEffect, useRef, useCallback, type ReactNode } from "react";
import api from "../api";
import chimeSound from "../assets/chime.mp3";
import { type LevelProps} from "../components/Level";
import "../styles/Home.css"
import Navbar from "../components/Navbar";
import PendingAssignmentsTable from "../components/PendingAssignmentsTable";
//import { type RootState } from "../redux/store";
import TakeQuizLive from "../components/TakeQuizLive";
import { useDispatch, useSelector } from 'react-redux';
import { setPendingAssignments, type PendingAssignment } from '../redux/pendingAssignmentsSlice';
import type { RootState } from '../redux/store';
//import type { WebSocketMessageProps } from "../components/shared/types";
//import ScoreBoard from "./ScoreBoard";
//import { clearLiveQuestionInfo} from "../redux/connectedUsersSlice";
//import type { AppDispatch } from "../redux/store";
import { useWebSocket } from "../components/context/WebSocketContext";
import type { WebSocketMessageProps, VideoSegment, MarkedWord } from "../components/shared/types";
import { useUserConnections } from "../components/context/UserConnectionsContext";
import { Outlet, useLocation, useNavigate } from "react-router-dom";

export type HomeStudentOutletContext = {
    setFinishedQuizPath: (path: string) => void;
    // Lets quiz pages (e.g. a reading passage) handle clicks on sense-tagged words the same way
    // as the teacher's pushed text: play the audio and add the sense's card to review.
    onMarkedWordClick: (word: Pick<MarkedWord, "text" | "sense_id">) => void;
    // The units page (Category.tsx): the latest assigned quiz still to do, whose button blinks.
    blinkQuizId?: number | null;
};
import CardReview from "../components/CardReview";
import TakeVideoQuizLive from "../components/TakeVideoQuizLive";
import StudentLiveVideo from "../components/StudentLiveVideo";
import SingleCardReview, { type ReviewCard } from "../components/SingleCardReview";
import DefinitionPopup from "../components/DefinitionPopup";
import DictionaryLookup from "../components/DictionaryLookup";
// import TranslationBox from "../components/TranslationBox";  // hidden for now (it was in the removed bottom bar)
import StudentShadowing from "../components/shadowing/StudentShadowing";
import type { ShadowingPrompt } from "../components/shadowing/evaluation";
import StudentPhonics from "../components/phonics/StudentPhonics";
import StudentSlowSpeaking from "../components/slowSpeaking/StudentSlowSpeaking";
import StudentAzure from "../components/azurePronunciation/StudentAzure";
import type { AzurePrompt } from "../components/azurePronunciation/azurePronClient";
import type { PhonicsPrompt } from "../components/phonics/phonicsPrompt";
import type { SlowSpeakingPrompt } from "../components/slowSpeaking/slowSpeakingClient";
import StudentIpa from "../components/ipa/StudentIpa";
import type { IpaPrompt } from "../components/ipa/ipaClient";
import { playWord } from "../components/shared/wordAudio";
import { PlayButton } from "../components/shadowing/PlayButton";
import PlaygroundRecorder from "../components/PlaygroundRecorder";

type HomeTab = "playground" | "quizzes";

// The teacher's live activities that are shown in Playground.
type ActivityKind = "image" | "video" | "audio" | "text" | "shadowing" | "phonics" | "slow_speaking" | "ipa" | "azure";
const ACTIVITY_NAMES: Record<ActivityKind, string> = {
    image: "an image",
    video: "a video",
    audio: "an audio to listen to",
    text: "a message",
    shadowing: "a shadowing exercise",
    phonics: "phonics sounds to listen to",
    slow_speaking: "a sentence to say slowly",
    ipa: "an IPA training prompt",
    azure: "a text to read aloud",
};
type Unseen = { kind: ActivityKind; toast: boolean };
// What the current activity is called in the Accept toast ("…in place of the image").
const CURRENT_NAMES: Record<ActivityKind, string> = {
    image: "the image",
    video: "the video",
    audio: "the audio",
    text: "the message",
    shadowing: "your shadowing exercise",
    phonics: "the phonics sounds",
    slow_speaking: "the sentence to say slowly",
    ipa: "the IPA training prompt",
    azure: "the text to read aloud",
};
// The content of live activities, by kind: what an arriving message brings.
interface ActivityContent {
    image?: string;
    video?: string;
    audio?: string;
    text?: { content: string; marked: MarkedWord[] };
    shadowing?: ShadowingPrompt;
    phonics?: PhonicsPrompt;
    slowSpeaking?: SlowSpeakingPrompt;
    ipa?: IpaPrompt;
    azure?: AzurePrompt;
}
// Activities held back while Playground shows another one, until the student accepts: the newest
// one's kind (shown in the toast, opened on Accept) and the content of each held kind (all applied
// on Accept, so none is lost).
type Incoming = { kind: ActivityKind; content: ActivityContent };

// What's kept in sessionStorage (per browser tab, per student) so a reload doesn't lose the
// live activities.
interface SavedLiveActivities {
    image: string | null;
    video: string | null;
    audio: string | null;
    text: string | null;
    markedWords: MarkedWord[];
    shadowing: ShadowingPrompt | null;
    phonics: PhonicsPrompt | null;
    slowSpeaking: SlowSpeakingPrompt | null;
    ipa: IpaPrompt | null;
    azure: AzurePrompt | null;
    active: ActivityKind | null; // the activity Playground shows
    incoming: Incoming | null;
    unseen: Unseen[];
}
const NO_LIVE_ACTIVITIES: SavedLiveActivities = {
    image: null, video: null, audio: null, text: null, markedWords: [], shadowing: null, phonics: null, slowSpeaking: null, ipa: null, azure: null, active: null, incoming: null, unseen: [],
};
const liveActivitiesKey = (name: string) => `live_activities:${name}`;

function loadLiveActivities(name: string): SavedLiveActivities {
    try {
        const raw = sessionStorage.getItem(liveActivitiesKey(name));
        if (!raw) return NO_LIVE_ACTIVITIES;
        const saved: SavedLiveActivities = { ...NO_LIVE_ACTIVITIES, ...(JSON.parse(raw) as Partial<SavedLiveActivities>) };
        // Saved before the recording prompt was removed: drop any trace of that activity.
        const known = (kind: string) => kind in ACTIVITY_NAMES;
        return {
            ...saved,
            active: saved.active && known(saved.active) ? saved.active : null,
            incoming: saved.incoming && known(saved.incoming.kind) ? saved.incoming : null,
            unseen: saved.unseen.filter((u) => known(u.kind)),
        };
    } catch {
        return NO_LIVE_ACTIVITIES;
    }
}

function saveLiveActivities(name: string, value: SavedLiveActivities) {
    try {
        sessionStorage.setItem(liveActivitiesKey(name), JSON.stringify(value));
    } catch {
        // Storage blocked or full: the activities just won't survive a reload.
    }
}
const HOME_TABS: [HomeTab, string][] = [["playground", "Playground"], ["quizzes", "Learn"]];

// userLevel: the student's level (teacher app → Users), matched to a Level by its level number in
// Learn (see Navbar); null = not set.
// isStudentStaff: may open every level, not only theirs and the ones below, and sees the levels'
// descriptions (see Navbar).
function HomeStudent({ userLevel = null, isStudentStaff = false }: { userLevel?: number | null; isStudentStaff?: boolean }) {
    const [levels, setLevels] = useState<LevelProps[]>([]);
    const pendingAssignments = useSelector((state: RootState) => state.pendingAssignments.assignments);
    // The pending assignments come from the server here, not only at login: they aren't kept over a
    // reload, and the teacher may assign a quiz while the student is logged in. Fetched when the page
    // opens, when the student comes back to the tab, every minute, and at once when the teacher
    // assigns one ("assignment_added", below).
    const location = useLocation();
    // The top-level tabs. Playground is shown on login (at "/"); the units and quizzes pages
    // (/categories/...) are in Quizzes, so opening one (a reload, a pending assignment's link)
    // switches to Quizzes; so does logging in with assignments pending (below).
    const [homeTab, setHomeTab] = useState<HomeTab>(location.pathname === "/" ? "playground" : "quizzes");
    const [tabPath, setTabPath] = useState(location.pathname);
    if (location.pathname !== tabPath) {
        setTabPath(location.pathname);
        if (location.pathname !== "/") setHomeTab("quizzes");
    }
    const dispatch = useDispatch();
    // Resolves to the list (null when it couldn't be loaded).
    const loadPendingAssignments = useCallback(() =>
        api.get("/api/assignments/pending/")
            .then((res) => {
                const list: PendingAssignment[] = res.data.pending_assignments ?? [];
                dispatch(setPendingAssignments(list));
                return list;
            })
            .catch((err) => { console.error("Error loading pending assignments:", err); return null; }),
    [dispatch]);
    // The toast for a quiz the teacher just assigned: "Unit — Quiz" and the quiz, or null when none / closed.
    const [assignmentToast, setAssignmentToast] = useState<{ text: string; quizId: number } | null>(null);
    // The latest assigned quiz still to do leads the student along the same path as finding a quiz
    // themselves: its category button on the level page and its button on the units page blink for
    // as long as it is pending (the student may go in and out of the units page), and stop once it
    // is done (it leaves the pending list). Accepting the toast, or logging in (or reloading) with
    // assignments pending, opens Learn's level page.
    const latestAssignment = pendingAssignments.length
        ? pendingAssignments.reduce((a, b) => (b.assigned_at > a.assigned_at ? b : a))
        : null;
    const blinkCategoryId = latestAssignment?.category_id ?? null;
    const blinkQuizId = latestAssignment?.quiz_id ?? null;
    const navigate = useNavigate();
    useEffect(() => {
        const load = loadPendingAssignments;
        const onVisible = () => { if (document.visibilityState === "visible") void load(); };
        // At login: with assignments pending, open Learn (the latest one's category blinks there).
        void load().then((list) => {
            if (list?.length) setHomeTab("quizzes");
        });
        const timer = window.setInterval(() => void load(), 60_000);
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [loadPendingAssignments]);
    const [showVocabReview, setShowVocabReview] = useState(false);
    // Cards due for review now, shown on the "Vocabulary Review" button. Counted by the same
    // endpoint the review uses, so the number matches what the review will show. Refreshed when
    // the review or the new-word pop-up closes (both can change which cards are due).
    const [dueCount, setDueCount] = useState<number | null>(null);
    // Latest image the teacher pushed to students (presigned S3 url), shown outside a live quiz.
    const { name } = useSelector((state: { user: { name: string; isLoggedIn: boolean } }) => state.user);
    // The live activities as saved in this browser tab, so a reload doesn't lose them.
    const [saved] = useState(() => loadLiveActivities(name));
    const [liveImageUrl, setLiveImageUrl] = useState<string | null>(saved.image);
    // Latest YouTube url the teacher pushed to students, shown outside a live quiz.
    const [liveVideoUrl, setLiveVideoUrl] = useState<string | null>(saved.video);
    // An audio the teacher sent (its link): Playground shows just a play button for it.
    const [liveAudioUrl, setLiveAudioUrl] = useState<string | null>(saved.audio);
    // Latest free-form text the teacher pushed to students, shown outside a live quiz.
    const [liveTextContent, setLiveTextContent] = useState<string | null>(saved.text);
    // Card shown for immediate review when the student clicks a marked (sense-tagged) word.
    // `autoPlay` = whether the panel should autoplay its audio (only when lemma differs from surface).
    const [reviewCard, setReviewCard] = useState<{ card: ReviewCard; autoPlay: boolean; audioMissing: boolean; surfaceWord: string } | null>(null);
    const reviewOpen = showVocabReview || reviewCard !== null;
    useEffect(() => {
        if (reviewOpen) return;
        let cancelled = false;
        api.get('/api/cards/due/')
            .then((res) => { if (!cancelled) setDueCount((res.data.due_cards ?? []).length); })
            .catch((err) => console.error('Error counting due cards:', err));
        return () => { cancelled = true; };
    }, [reviewOpen]);
    // Card whose definition is shown on a repeat click of a marked word (read-only, no rating).
    const [definitionCard, setDefinitionCard] = useState<{ card: ReviewCard; autoPlay: boolean; audioMissing: boolean; surfaceWord: string } | null>(null);
    // Words the teacher marked "to learn" in the pushed text; shown to the student as buttons.
    const [liveTextMarkedWords, setLiveTextMarkedWords] = useState<MarkedWord[]>(saved.markedWords);

    const {liveQuizId, liveQuestionNumber, setLiveQuizId, setLiveQuestionNumber} = useUserConnections();
    // A live quiz the teacher just started, waiting for the student to accept it in a toast (as
    // Shadowing, Phonics… do), and the latest question and video segment the teacher sent
    // meanwhile, so accepting opens there. A reconnect during a live quiz (welcome_message) still
    // goes straight back in.
    const [quizInvite, setQuizInvite] = useState<string | null>(null);
    const quizInviteQuestion = useRef<number | undefined>(undefined);
    const quizInviteSegment = useRef<number | undefined>(undefined);
    // The video segment a video live quiz opens at (the one sent before Accept, if any).
    const [liveQuizStartSegment, setLiveQuizStartSegment] = useState<number | undefined>(undefined);
    // Whether the teacher ticked Show Listening Tip when sending that segment.
    const quizInviteShowTip = useRef(false);
    const [liveQuizStartShowTip, setLiveQuizStartShowTip] = useState(false);
    // The rewatches the teacher allowed for that segment (undefined: the app's default).
    const quizInviteMaxRewatches = useRef<number | undefined>(undefined);
    const [liveQuizStartMaxRewatches, setLiveQuizStartMaxRewatches] = useState<number | undefined>(undefined);

    // While the student is on a take-quiz route, disable the Navbar so they leave via "Terminate Quiz".
    // TakeQuiz reports the path of a quiz it finished (via Outlet context), so the Navbar is
    // re-enabled on the "Quiz Completed" screen. Starting another quiz is a new path, so it's
    // disabled again. Any navigation also clears it, so retaking the same quiz (same path) is disabled too.
    const [finishedQuizPath, setFinishedQuizPath] = useState<string | null>(null);
    const [prevPathname, setPrevPathname] = useState(location.pathname);
    if (prevPathname !== location.pathname) {
        setPrevPathname(location.pathname);
        setFinishedQuizPath(null);
    }
    const inQuiz = /\/take_(video_|reading_)?quiz\//.test(location.pathname) && finishedQuizPath !== location.pathname;

    // Live activities that arrived while the student wasn't on Playground: the tab's badge, and a
    // toast each (toast: false once closed). One per kind; opening Playground clears them.
    const [unseen, setUnseen] = useState<Unseen[]>(saved.unseen);
    if (homeTab === "playground" && unseen.length > 0) setUnseen([]);
    // Called by the message handler, which can't see the current tab: noted as unseen, and
    // cleared above at once if Playground is open.
    const noteArrival = (kind: ActivityKind) =>
        setUnseen((all) => [...all.filter((u) => u.kind !== kind), { kind, toast: true }]);

    // Playground shows one activity at a time: the latest. Its Shadowing exercise is kept here
    // (StudentShadowing shows it).
    const [shadowingPrompt, setShadowingPrompt] = useState<ShadowingPrompt | null>(saved.shadowing);
    // The letters or digraphs the teacher sent from the Phonics tab (StudentPhonics shows them).
    const [phonicsPrompt, setPhonicsPrompt] = useState<PhonicsPrompt | null>(saved.phonics);
    // The sentence the teacher sent from Speaking → Slow Speaking (StudentSlowSpeaking shows it).
    const [slowSpeakingPrompt, setSlowSpeakingPrompt] = useState<SlowSpeakingPrompt | null>(saved.slowSpeaking);
    // The IPA training prompt sent from the teacher's IPA Training tab (StudentIpa shows it).
    const [ipaPrompt, setIpaPrompt] = useState<IpaPrompt | null>(saved.ipa);
    // A text to read aloud, sent from the teacher's Azure Pronunciation Check tab (StudentAzure).
    const [azurePrompt, setAzurePrompt] = useState<AzurePrompt | null>(saved.azure);
    const [activeKind, setActiveKind] = useState<ActivityKind | null>(saved.active);
    const [incoming, setIncoming] = useState<Incoming | null>(saved.incoming);
    // What Playground is showing (the active activity, if it's still there: image, video and
    // text can be dismissed).
    const showingActivity =
        (activeKind === "image" && !!liveImageUrl) ||
        (activeKind === "video" && !!liveVideoUrl) ||
        (activeKind === "audio" && !!liveAudioUrl) ||
        (activeKind === "text" && !!liveTextContent) ||
        (activeKind === "shadowing" && !!shadowingPrompt) ||
        (activeKind === "phonics" && !!phonicsPrompt) ||
        (activeKind === "slow_speaking" && !!slowSpeakingPrompt) ||
        (activeKind === "ipa" && !!ipaPrompt) ||
        (activeKind === "azure" && !!azurePrompt);
    // An activity with its own Record button: the Playground microphone is hidden meanwhile, so
    // there's one way to record (a take of the exercise isn't sent as a voice message by mistake).
    const recordingActivity = showingActivity && (
        activeKind === "shadowing" || activeKind === "phonics" || activeKind === "slow_speaking" || activeKind === "ipa" || activeKind === "azure");

    // What the message handler (subscribed once) needs to see of the current view.
    const viewRef = useRef({ homeTab, showingActivity, incoming });
    useEffect(() => {
        viewRef.current = { homeTab, showingActivity, incoming };
    }, [homeTab, showingActivity, incoming]);

    // Puts activities' content in place.
    const applyContent = (c: ActivityContent) => {
        if (c.image !== undefined) setLiveImageUrl(c.image);
        if (c.video !== undefined) setLiveVideoUrl(c.video);
        if (c.audio !== undefined) setLiveAudioUrl(c.audio);
        if (c.text) {
            setLiveTextContent(c.text.content);
            setLiveTextMarkedWords(c.text.marked);
        }
        if (c.shadowing) setShadowingPrompt(c.shadowing);
        if (c.phonics) setPhonicsPrompt(c.phonics);
        if (c.slowSpeaking) setSlowSpeakingPrompt(c.slowSpeaking);
        if (c.ipa) setIpaPrompt(c.ipa);
        if (c.azure) setAzurePrompt(c.azure);
    };

    // A live activity arrived with its content. While Playground (the open tab) shows an activity,
    // it's held for the student to accept, and what they're on isn't touched; otherwise it's put in
    // place and shown now (on Quizzes, with a toast and the badge).
    const arrive = (kind: ActivityKind, content: ActivityContent) => {
        const view = viewRef.current;
        const all = { ...view.incoming?.content, ...content };
        if (view.homeTab === "playground" && view.showingActivity) {
            const held = { kind, content: all };
            viewRef.current = { ...view, incoming: held };
            setIncoming(held);
            return;
        }
        applyContent(all);
        viewRef.current = { ...view, incoming: null };
        setIncoming(null);
        setActiveKind(kind);
        noteArrival(kind);
    };

    // The student accepted the held activities: their content goes in place, and the newest one
    // replaces what Playground shows.
    const acceptIncoming = () => {
        if (!incoming) return;
        applyContent(incoming.content);
        setActiveKind(incoming.kind);
        setIncoming(null);
    };

    // Saves the live activities in this browser tab (sessionStorage) whenever they change.
    useEffect(() => {
        saveLiveActivities(name, {
            image: liveImageUrl,
            video: liveVideoUrl,
            audio: liveAudioUrl,
            text: liveTextContent,
            markedWords: liveTextMarkedWords,
            shadowing: shadowingPrompt,
            phonics: phonicsPrompt,
            slowSpeaking: slowSpeakingPrompt,
            ipa: ipaPrompt,
            azure: azurePrompt,
            active: activeKind,
            incoming,
            unseen,
        });
    }, [name, liveImageUrl, liveVideoUrl, liveAudioUrl, liveTextContent, liveTextMarkedWords, shadowingPrompt, phonicsPrompt, slowSpeakingPrompt, ipaPrompt, azurePrompt, activeKind, incoming, unseen]);

    const {eventEmitter, websocketRef} = useWebSocket();

    // true of live quiz is a video quiz
    const [isLiveVideoQuiz, setIsLiveVideoQuiz] = useState(false);
    const [liveQuizVideoUrl, setLiveQuizVideoUrl] = useState<string | null>(null);
    const [liveQuizVideoSegments, setLiveQuizVideoSegments] = useState<VideoSegment[]>([]);

    // Chime played when the teacher pushes an image or video to the student.
    const chimeAudioRef = useRef<HTMLAudioElement | null>(null);

    useEffect(() => {
        chimeAudioRef.current = new Audio(chimeSound);
    }, []);

 useEffect(() => {
      const handleMessage = (data: WebSocketMessageProps) => {
        //console.log("HomeStudent: handleMessage called with data:", data);
    
        if (data.message_type === "live_quiz_id") {
            console.log("HomeStudent: received live_quiz_id message from server, quiz id:", data.content);
            // Held for the student to accept (acceptQuizInvite), not opened at once.
            setQuizInvite(data.content);
            quizInviteQuestion.current = undefined;
            quizInviteSegment.current = undefined;
            quizInviteShowTip.current = false;
            quizInviteMaxRewatches.current = undefined;
            chimeAudioRef.current?.play().catch(() => {});
        }
        else if (data.message_type === "live_question_number") {
            // Noted while the quiz waits to be accepted (the quiz takes them itself once it's open).
            quizInviteQuestion.current = Number(data.content);
        }
        else if (data.message_type === "video_segment_number") {
            // Likewise for a video quiz's segment; a new segment comes before its questions.
            quizInviteSegment.current = Number(data.content);
            quizInviteShowTip.current = data.show_listening_tip === true;
            quizInviteMaxRewatches.current = data.max_rewatches;
            quizInviteQuestion.current = undefined;
        }
        else if (data.message_type === "live_image") {
            // Teacher pushed an image to students; show the latest one.
            arrive("image", { image: data.content });
            chimeAudioRef.current?.play().catch((error) => {
                console.error("Error playing chime sound:", error);
            });
        }
        else if (data.message_type === "live_video") {
            // Teacher pushed a YouTube video to students; show the latest one (student presses Play).
            arrive("video", { video: data.content });
            chimeAudioRef.current?.play().catch((error) => {
                console.error("Error playing chime sound:", error);
            });
        }
        else if (data.message_type === "live_audio") {
            // Teacher pushed an audio to students: just a play button for it (the student presses Play).
            arrive("audio", { audio: data.content });
            chimeAudioRef.current?.play().catch(() => {});
        }
        else if (data.message_type === "live_text") {
            // Teacher pushed a text message to students; show the latest one, plus any marked words.
            const marked = data.marked_words ?? [];
            arrive("text", { text: { content: data.content, marked } });
            chimeAudioRef.current?.play().catch((error) => {
                console.error("Error playing chime sound:", error);
            });
        }
        else if (data.message_type === "shadowing_prompt") {
            // A new Shadowing exercise (shown by StudentShadowing in Playground).
            const shadowing = data.content as ShadowingPrompt;
            // The Vietnamese pronunciation code of each word, from Django (sentence_viet).
            console.log("HomeStudent: shadowing sentence_viet:", shadowing.sentence_viet ?? "(none sent)");
            if (shadowing.sentence_viet) console.table(shadowing.sentence_viet);
            arrive("shadowing", { shadowing });
            chimeAudioRef.current?.play().catch(() => {});
        }
        else if (data.message_type === "phonics_prompt") {
            // Letters or digraphs to listen to, sent from the teacher's Phonics tab.
            arrive("phonics", { phonics: data.content as PhonicsPrompt });
            chimeAudioRef.current?.play().catch(() => {});
        }
        else if (data.message_type === "slow_speaking_prompt") {
            // A sentence to say slowly, word by word, sent from the teacher's Speaking → Slow Speaking tab.
            arrive("slow_speaking", { slowSpeaking: data.content as SlowSpeakingPrompt });
            chimeAudioRef.current?.play().catch(() => {});
        }
        else if (data.message_type === "azure_prompt") {
            // A text to read aloud, sent from the teacher's Azure Pronunciation Check tab.
            arrive("azure", { azure: data.content as AzurePrompt });
            chimeAudioRef.current?.play().catch(() => {});
        }
        else if (data.message_type === "ipa_prompt") {
            // IPA training prompt sent from the teacher's IPA Training tab.
            arrive("ipa", { ipa: data.content as IpaPrompt });
            chimeAudioRef.current?.play().catch(() => {});
        }
        else if (data.message_type === "live_quiz_terminated") {
            //console.log("HomeStudent: Received terminate_live_quiz message from server.");
             setLiveQuizId(null);
             setQuizInvite(null);
             setIsLiveVideoQuiz(false);
             //setLiveQuestionNumber(undefined);
        }
      }
      // Subscribe to the "message" event
      eventEmitter?.on("message", handleMessage);
      // Cleanup the event listener on unmount
      return () => {
        eventEmitter?.off("message", handleMessage);
      };
    }, [eventEmitter]); // Only include eventEmitter in the dependency array

    // The student accepted the live quiz: it opens (at the question the teacher is on, if one was
    // sent while it waited), and the server is told the student has it.
    const acceptQuizInvite = () => {
        if (!quizInvite) return;
        // Always set, so a question number left from an earlier quiz isn't taken for this one's.
        setLiveQuestionNumber?.(quizInviteQuestion.current);
        setLiveQuizStartSegment(quizInviteSegment.current);
        setLiveQuizStartShowTip(quizInviteShowTip.current);
        setLiveQuizStartMaxRewatches(quizInviteMaxRewatches.current);
        setLiveQuizId(quizInvite);
        websocketRef.current?.send(JSON.stringify({
            message_type: "student_acknowleged_live_quiz_id",
            message: quizInvite,  // the quiz id
            user_name: name,
        }));
        setQuizInvite(null);
    };

    // The teacher assigned a quiz to this student (ws-server sends it only to them): refresh the
    // list, chime, and say so in a toast.
    useEffect(() => {
        const onAssignment = (data: WebSocketMessageProps) => {
            if (data.message_type !== "assignment_added") return;
            const added = data.content as { users: string[]; quiz_id: number; quiz_name: string; unit_name: string };
            if (!added?.users?.includes(name)) return;
            loadPendingAssignments();
            setAssignmentToast({ text: `${added.unit_name} — ${added.quiz_name}`, quizId: added.quiz_id });
            chimeAudioRef.current?.play().catch(() => {});
        };
        eventEmitter?.on("message", onAssignment);
        return () => { eventEmitter?.off("message", onAssignment); };
    }, [eventEmitter, name, loadPendingAssignments]);

    // Student clicked a marked word: play its Azure TTS audio, and — if it's tied to a dictionary
    // sense — add that card to the review queue. First click: show the review flashcard. Repeat
    // clicks (already in review): just show the definition once the audio finishes.
    const handleMarkedWordClick = (word: Pick<MarkedWord, "text" | "sense_id">) => {

        // The panel opens once we have BOTH the card (from the API) and the surface audio's outcome
        // (finished playing, or no file). With no audio the panel STILL opens, just with a warning.
        let card: (ReviewCard & { created: boolean }) | null = null;
        let audioOutcome: "ended" | "missing" | null = null;
        let shown = false;
        const maybeShow = () => {
            if (shown || card === null || audioOutcome === null) return;
            shown = true;
            const audioMissing = audioOutcome === "missing";
            // Autoplay the panel's (lemma) audio only when it differs from the surface form.
            const autoPlay = card.text.trim().toLowerCase() !== word.text.trim().toLowerCase();
            const payload = { card, autoPlay, audioMissing, surfaceWord: word.text };
            if (card.created) setReviewCard(payload);
            else setDefinitionCard(payload);
        };

        // Matilda's audio, or the older Azure voice when she has none yet; "missing" when neither plays.
        playWord(word.text, { playbackRate: 0.85 }).done.then((outcome) => { audioOutcome = outcome; maybeShow(); });

        if (word.sense_id != null) {
            api.post<ReviewCard & { created: boolean }>(`/api/cards/from-sense/${word.sense_id}/add-to-review/`)
                .then((res) => { card = res.data; maybeShow(); })
                .catch((err) => console.error("Error adding sense card to review:", err));
        }
    };

    // Render the pushed text, turning each marked occurrence (located by its character offset)
    // into an inline button and leaving the rest as plain text.
    const renderTextWithButtons = (text: string, marked: MarkedWord[]): ReactNode => {
        if (marked.length === 0) return text;
        const sorted = [...marked].sort((a, b) => a.start - b.start);
        const parts: ReactNode[] = [];
        let cursor = 0;
        sorted.forEach((word) => {
            const end = word.start + word.text.length;
            if (word.start < cursor) return; // skip overlaps (shouldn't happen)
            if (word.start > cursor) parts.push(text.slice(cursor, word.start));
            parts.push(
                <button
                    key={`w-${word.index}`}
                    onClick={() => handleMarkedWordClick(word)}
                    className="inline bg-white underline px-1 cursor-pointer"
                >
                    {text.slice(word.start, end)}
                </button>
            );
            cursor = end;
        });
        if (cursor < text.length) parts.push(text.slice(cursor));
        return parts;
    };

    // The levels, once on mount.
    useEffect(() => {
        api
            .get("/api/levels/")
            .then((res) => setLevels(res.data as LevelProps[]))
            .catch((err) => alert(err));
    }, []);

    // The vocabulary review opens only from the "Vocabulary Review" button (no longer on login).
    // If a live quiz becomes active while it's open, close it.
    // (Adjusted while rendering, not in an effect: no extra render with both shown.)
    if (liveQuizId && showVocabReview) setShowVocabReview(false);
    // A live quiz shows in Playground: go there (on Accept, or a reconnect into one).
    if (liveQuizId && homeTab !== "playground") setHomeTab("playground");

    // Listen for user logging out in other tabs. If that happends, reload this tab to reflect the logout state
    // which effectively logs out this tab as well and redirects to login page

    // KPHAM: this logic works in conjunction with ProtecedRoute component
    // in which, upon component mount, the loggedin state of the use is checked before 
    // attempting to authorize access to protected routes
    const live_question_attempt_finished = () => {
       //console.log("HomeStudent: ****************** live_question_attempt_finished called, clearing liveQuestionNumber");
       // setLiveQuestionNumber(undefined);  // reset this so that the next time a new question is received, 
        // the liveQuestionNumber prop will be refreshed and TakeQuizLive) will be rendered with new question
    }
//https://www.youtube.com/watch?v=ivg_Yc-YDYo
// const wsUrl = `${import.meta.env.VITE_WS_PROTOCOL}://${import.meta.env.VITE_WS_URL}/`;
   
    useEffect(() => {
        // call api to retrieve the current live quiz
        if (liveQuizId) {
            api.get(`/api/quizzes/${liveQuizId}/`)
            .then((res) => res.data)
            .then((data) => {
                console.log("in HomeStudent: Quiz  Data:", data);
                if (data.video_url && data.video_segments) {
                    console.log("TakeQuizLive: Quiz has video segments, video url:", data.video_url);
                    setIsLiveVideoQuiz(true);
                    setLiveQuizVideoUrl(data.video_url);
                    setLiveQuizVideoSegments(data.video_segments);
                }
            })
        }   
    }, [liveQuizId]);  // empty dependency array to run only once on mount
   
    return (
        <div className="bg-amber-300 h-full w-full">       
            <div>
                    <>
                    {/* Top-level tabs (locked while taking a quiz, so it isn't left half done). */}
                    {/* Tab row: the tabs, then the Vocabulary Review button and the dictionary lookup
                        (with its language dropdown), so these stay visible on every tab. */}
                    <div className="flex items-end gap-4 bg-cyan-300 px-10 pt-2">
                    <div role="tablist" aria-label="Home" className="flex gap-1">
                        {HOME_TABS.map(([tab, label]) => (
                            <button
                                key={tab}
                                role="tab"
                                aria-selected={homeTab === tab}
                                onClick={() => setHomeTab(tab)}
                                disabled={(inQuiz || !!liveQuizId) && homeTab !== tab}
                                title={liveQuizId && homeTab !== tab ? "You're in a live quiz."
                                    : inQuiz && homeTab !== tab ? "Finish or use “Terminate Quiz” to leave the quiz first." : undefined}
                                className={`px-5 py-2 rounded-t-md text-base font-semibold ${
                                    homeTab === tab
                                        ? "bg-cyan-200 text-cyan-900"
                                        : "bg-cyan-500 text-white hover:bg-cyan-600 disabled:opacity-50 disabled:cursor-not-allowed"
                                }`}
                            >
                                {label}
                                {tab === "playground" && unseen.length > 0 && (
                                    <span
                                        className="ml-2 inline-flex items-center gap-1 rounded-full bg-red-600 px-2 text-xs text-white animate-pulse"
                                        title="New from your teacher"
                                    >
                                        ● {unseen.length}
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                        <div className="ml-auto flex items-center gap-2 pb-2">
                            <button
                                onClick={() => setShowVocabReview(true)}
                                disabled={inQuiz || !!liveQuizId}
                                className={`text-white text-sm px-3 py-1 rounded-md whitespace-nowrap ${
                                    dueCount ? "bg-amber-700 hover:bg-amber-800" : "bg-green-600 hover:bg-green-800"
                                } ${
                                    inQuiz || liveQuizId ? "opacity-50 cursor-not-allowed" : ""
                                }`}
                            >
                                Vocabulary Review{dueCount !== null && ` (${dueCount})`}
                            </button>
                            <DictionaryLookup />
                        </div>
                    </div>
                    {/* Learn: the level tabs and the selected level's panel: the level's page (its
                        description and categories) or, once one is opened, the units and quizzes pages
                        (kept mounted, hidden, on Playground). It fills the screen (see Navbar), less the
                        pending assignments' table on its right, when there are any. */}
                    <div role="tabpanel" aria-label="Learn" hidden={homeTab !== "quizzes"}
                        className={`bg-cyan-200 min-h-screen px-10 py-3 gap-4 ${homeTab === "quizzes" ? "flex flex-row" : "hidden"}`}>
                        <Navbar
                            role="student"
                            levels={levels}
                            userLevel={userLevel}
                            allLevelsOpen={isStudentStaff}
                            showDescriptions={isStudentStaff}
                            disabled={inQuiz}
                            blinkCategoryId={blinkCategoryId}
                        >
                            <Outlet context={{
                                setFinishedQuizPath, onMarkedWordClick: handleMarkedWordClick, blinkQuizId,
                            } satisfies HomeStudentOutletContext} />
                        </Navbar>
                        {pendingAssignments.length > 0 && (
                            <PendingAssignmentsTable assignments={pendingAssignments} levels={levels} />
                        )}
                    </div>
                    {/* Playground: the teacher's live activities (image, video, text, Shadowing,
                        phonics, IPA). They arrive in any tab; while the student is on Quizzes they wait
                        here, and a toast and the tab's badge say so. */}
                    <div role="tabpanel" aria-label="Playground" hidden={homeTab !== "playground"} className={`bg-cyan-200 px-10 py-6 min-h-[75vh] ${homeTab === "playground" ? "flex flex-col" : "hidden"}`}>
                        {/* A live quiz (the activities stay mounted, hidden). */}
                        {liveQuizId && (
                            <div>
                                {(isLiveVideoQuiz && liveQuizVideoUrl) ?
                                    <TakeVideoQuizLive
                                        user_name={name}
                                        live_quiz_id={liveQuizId}
                                        video_url={liveQuizVideoUrl}
                                        video_segments={liveQuizVideoSegments}
                                        playKey={1}
                                        parent_callback={live_question_attempt_finished}
                                        initial_segment_number={liveQuizStartSegment}
                                        initial_show_listening_tip={liveQuizStartShowTip}
                                        initial_max_rewatches={liveQuizStartMaxRewatches}
                                        initial_question_number={liveQuestionNumber}
                                    />
                                :
                                    <div className="py-2">
                                        <TakeQuizLive
                                            parent_callback={live_question_attempt_finished}
                                            live_quiz_id={liveQuizId}
                                            live_question_number={liveQuestionNumber?.toString()}
                                        />
                                    </div>
                                }
                            </div>
                        )}
                        <div className={liveQuizId ? "hidden" : "contents"}>
                        {activeKind === "image" && liveImageUrl && (
                            <div className="flex flex-col items-center my-4">
                                <img
                                    src={liveImageUrl}
                                    alt="Image from teacher"
                                    className="max-h-[70vh] max-w-full rounded-lg border-2 border-gray-400 shadow-lg"
                                />
                                <button
                                    onClick={() => setLiveImageUrl(null)}
                                    className="mt-2 px-4 py-1 rounded-md bg-gray-600 hover:bg-gray-800 text-white text-sm"
                                >
                                    Dismiss
                                </button>
                            </div>
                        )}
                        {activeKind === "video" && liveVideoUrl && (
                            <StudentLiveVideo
                                videoUrl={liveVideoUrl}
                                onDismiss={() => setLiveVideoUrl(null)}
                            />
                        )}
                        {activeKind === "audio" && liveAudioUrl && (
                            <div className="flex flex-col items-center my-4 gap-3">
                                <div className="bg-white border-2 border-gray-400 rounded-lg shadow-lg px-8 py-6 flex flex-col items-center gap-2">
                                    <p className="text-gray-700">Listen</p>
                                    {/* Keyed by the link, so a new audio starts from the beginning. */}
                                    <PlayButton key={liveAudioUrl} src={liveAudioUrl} label="Play the audio" showTime />
                                </div>
                                <button
                                    onClick={() => setLiveAudioUrl(null)}
                                    className="px-4 py-1 rounded-md bg-gray-600 hover:bg-gray-800 text-white text-sm"
                                >
                                    Dismiss
                                </button>
                            </div>
                        )}
                        {activeKind === "text" && liveTextContent && (
                            <div className="flex flex-col items-center my-4">
                                {/* The text, with each teacher-marked word turned into an inline button. */}
                                <div className="max-w-2xl w-full bg-white border-2 border-gray-400 rounded-lg shadow-lg p-5 text-base text-gray-800 whitespace-pre-wrap leading-relaxed">
                                    {renderTextWithButtons(liveTextContent, liveTextMarkedWords)}
                                </div>
                                <button
                                    onClick={() => { setLiveTextContent(null); setLiveTextMarkedWords([]); }}
                                    className="mt-2 px-4 py-1 rounded-md bg-gray-600 hover:bg-gray-800 text-white text-sm"
                                >
                                    Dismiss
                                </button>
                            </div>
                        )}
                        {/* Keyed by the exercise, so a new one starts clean (no old take or result). Each
                            activity's × (top-right) closes it, as Dismiss does for an image or text. */}
                        <StudentShadowing
                            key={shadowingPrompt?.shadowing_id ?? "none"}
                            prompt={shadowingPrompt}
                            hidden={activeKind !== "shadowing"}
                            onClose={() => setShadowingPrompt(null)}
                        />
                        {/* Keyed by the exercise, so its sounds are fetched afresh. */}
                        <StudentPhonics
                            key={phonicsPrompt?.phonics_id ?? "none"}
                            prompt={phonicsPrompt}
                            hidden={activeKind !== "phonics"}
                            onClose={() => setPhonicsPrompt(null)}
                        />
                        {/* Keyed by the sentence sent, so a new one starts clean. */}
                        <StudentSlowSpeaking
                            key={slowSpeakingPrompt?.exercise_id ?? "none"}
                            prompt={slowSpeakingPrompt}
                            hidden={activeKind !== "slow_speaking"}
                            onClose={() => setSlowSpeakingPrompt(null)}
                        />
                        {/* Keyed by the IPA exercise, so its clips and state start clean. */}
                        <StudentIpa
                            key={ipaPrompt?.ipa_id ?? "none"}
                            prompt={ipaPrompt}
                            hidden={activeKind !== "ipa"}
                            onClose={() => setIpaPrompt(null)}
                        />
                        {/* Keyed by the text sent, so a new one starts clean. */}
                        <StudentAzure
                            key={azurePrompt?.azure_id ?? "none"}
                            prompt={azurePrompt}
                            hidden={activeKind !== "azure"}
                            onClose={() => setAzurePrompt(null)}
                        />
                        {/* The student's microphone, pinned to the bottom of Playground (mt-auto, in the
                            panel's column): a recording goes to the teacher's Playground tab. Not while
                            an activity with its own Record button is shown (unmounting it stops a
                            recording in progress). */}
                        </div>
                        {!recordingActivity && !liveQuizId && (
                            <div className="mt-auto border-t border-cyan-400 pt-2">
                                <PlaygroundRecorder />
                            </div>
                        )}
                    </div>
                    </>

            </div>

            {/* An activity held while Playground shows another: Accept swaps it in. A newer one takes
                its place in the toast. */}
            {!liveQuizId && !quizInvite && homeTab === "playground" && incoming && (
                <div className="fixed top-4 right-4 z-40 w-80 rounded-lg border-2 border-cyan-500 bg-white p-3 shadow-xl" role="status">
                    <p className="text-sm text-gray-800">
                        🔔 Your teacher sent {ACTIVITY_NAMES[incoming.kind]}
                        {incoming.kind === "shadowing" ? " (a new sentence)" : ""}. Accept it to open it in place of
                        {activeKind ? ` ${CURRENT_NAMES[activeKind]}` : " what you're on"}.
                    </p>
                    <button
                        onClick={acceptIncoming}
                        className="mt-2 rounded-md bg-cyan-600 px-3 py-1 text-sm font-semibold text-white hover:bg-cyan-700"
                    >
                        Accept
                    </button>
                </div>
            )}

            {/* The toasts, stacked top right (20px in), none during a live quiz: a quiz the teacher just
                assigned (on any tab; it stays until the student opens the assignments or closes it),
                then the live activities that arrived while the student wasn't on Playground (they
                stay until the student goes to Playground or closes them; the tab's badge stays then). */}
            {!liveQuizId && (quizInvite || assignmentToast || (homeTab !== "playground" && unseen.some((u) => u.toast))) && (
                <div className="fixed top-[20px] right-[20px] z-50 flex w-80 flex-col gap-2">
                    {/* A live quiz the teacher started: first, on any tab; Accept opens it. */}
                    {quizInvite && (
                        <div role="status" className="rounded-lg border-2 border-amber-500 bg-white p-3 shadow-xl">
                            <p className="text-sm text-gray-800">
                                🔔 Your teacher started a live quiz. Accept it to join.
                            </p>
                            <button
                                onClick={acceptQuizInvite}
                                className="mt-2 rounded-md bg-amber-600 px-3 py-1 text-sm font-semibold text-white hover:bg-amber-700"
                            >
                                Accept
                            </button>
                        </div>
                    )}
                    {assignmentToast && (
                        <div role="status" className="rounded-lg border-2 border-red-400 bg-white p-3 shadow-xl">
                            <div className="flex items-start gap-2">
                                <p className="flex-1 text-sm text-gray-800">
                                    ★ Your teacher gave you a new assignment: <span className="font-semibold">{assignmentToast.text}</span>
                                    {inQuiz ? ". Open it once you finish this quiz." : "."}
                                </p>
                                <button onClick={() => setAssignmentToast(null)} aria-label="Close" className="text-gray-500 hover:text-gray-800">✕</button>
                            </div>
                            <button
                                onClick={() => {
                                    // Learn's level page, where the latest assigned quiz's category blinks.
                                    setAssignmentToast(null);
                                    navigate("/");
                                    setHomeTab("quizzes");
                                }}
                                disabled={inQuiz}
                                title={inQuiz ? "Finish or use “Terminate Quiz” to leave the quiz first." : undefined}
                                className="mt-2 rounded-md bg-red-600 px-3 py-1 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Show me
                            </button>
                        </div>
                    )}
                    {homeTab !== "playground" && unseen.filter((u) => u.toast).map((u) => (
                        <div key={u.kind} role="status" className="rounded-lg border-2 border-cyan-500 bg-white p-3 shadow-xl">
                            <div className="flex items-start gap-2">
                                <p className="flex-1 text-sm text-gray-800">
                                    🔔 Your teacher sent {ACTIVITY_NAMES[u.kind]}
                                    {u.kind === "shadowing" ? " (a new sentence)" : ""}. Accept it to open it in Playground
                                    {inQuiz ? " once you finish this quiz" : ""}.
                                </p>
                                <button
                                    onClick={() => setUnseen((all) => all.map((x) => (x.kind === u.kind ? { ...x, toast: false } : x)))}
                                    aria-label="Close"
                                    className="text-gray-500 hover:text-gray-800"
                                >
                                    ✕
                                </button>
                            </div>
                            {/* Opens this activity (another may have come after it) in Playground. The
                                tabs are locked during a quiz, so it waits until the quiz is done. */}
                            <button
                                onClick={() => { setActiveKind(u.kind); setHomeTab("playground"); }}
                                disabled={inQuiz}
                                title={inQuiz ? "Finish or use “Terminate Quiz” to leave the quiz first." : undefined}
                                className="mt-2 rounded-md bg-cyan-600 px-3 py-1 text-sm font-semibold text-white hover:bg-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Accept
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* Vocabulary review, opened from the "Vocabulary Review" button (not during a live quiz). */}
            {showVocabReview && !liveQuizId && (
                <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 overflow-y-auto p-4">
                    <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl my-8">
                        <CardReview
                            onComplete={() => setShowVocabReview(false)}
                        />
                    </div>
                </div>
            )}

            {reviewCard && (
                <SingleCardReview
                    card={reviewCard.card}
                    autoPlay={reviewCard.autoPlay}
                    audioMissing={reviewCard.audioMissing}
                    surfaceWord={reviewCard.surfaceWord}
                    onClose={() => setReviewCard(null)}
                />
            )}

            {definitionCard && (
                <DefinitionPopup
                    card={definitionCard.card}
                    autoPlay={definitionCard.autoPlay}
                    audioMissing={definitionCard.audioMissing}
                    surfaceWord={definitionCard.surfaceWord}
                    onClose={() => setDefinitionCard(null)}
                />
            )}

        </div>

    );
}

export default HomeStudent;

/*
return (
       
            <div className="grid grid-cols-[2fr_1fr] bg-gray-100 mx-10 my-0 h-screen">
                <div>
   
                    <div className="flex flex-col bg-amber-200 py-2 px-10">
                        <div className='col-span-9 bg-bgColor2 text-textColor2 text-lg m-1'>
                            <Navbar role="student" levels={levels} />
                        </div>
                    </div>
                    <VidStack />

            
                    {liveQuizId &&
                        <TakeQuizLive parent_callback={live_question_attempt_finished} quiz_id={liveQuizId} question_number={liveQuestionNumber} />
                    }
                    <Outlet context={{ setFinishedQuizPath, onMarkedWordClick: handleMarkedWordClick } satisfies HomeStudentOutletContext} />
                </div>
                <div className="flex flex-col">
                    <div className="bg-blue-200">
                        <ScoreBoard  />
                        <MessageControlStudent parent_callback={handle_callback} />

                    </div>
     
                </div>
            </div>

    );
*/
