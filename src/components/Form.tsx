import { useState } from "react";
import api from "../api";
import { useNavigate } from "react-router-dom";
import { ACCESS_TOKEN, REFRESH_TOKEN } from "../constants";
import LoadingIndicator from "./LoadingIndicator"
import { setUser } from "../redux/userSlice";
import { useDispatch } from "react-redux";
import { setPendingAssignments } from "../redux/pendingAssignmentsSlice";

// Registration is shown but switched off for now: set to true to open it again, and set
// REGISTRATION_OPEN=true on the Django server, which refuses sign-ups otherwise.
const REGISTRATION_OPEN: boolean = false;

const inputClass = "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-gray-900 focus:border-blue-500 focus:outline-none";
const buttonClass = "w-full rounded-md px-4 py-2 font-semibold text-white enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50";

interface FormProps {
    route: string;
    method: "login" | "register";
}
// const baseURL = import.meta.env.VITE_API_URL
function Form({ route, method }: FormProps) {

    const user_name_env = import.meta.env.VITE_USER_NAME
    const password_env = import.meta.env.VITE_PASSWORD

    //console.log("User name from env:", user_name_env);

    const [username, setUsername] = useState(user_name_env);
    const [password, setPassword] = useState(password_env);
    const [email, setEmail] = useState(""); // register only: the server requires one
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const name = method === "login" ? "Login" : "Register";

    const dispatch = useDispatch();

    const closed = method === "register" && !REGISTRATION_OPEN;

    const handleSubmit = async (e: any) => {
        e.preventDefault();
        if (closed) return;
        setLoading(true);

        try {
            const res = await api.post(route, method === "register" ? { username, email, password } : { username, password })
            if (method === "login") {
                localStorage.setItem(ACCESS_TOKEN, res.data.access);
                localStorage.setItem(REFRESH_TOKEN, res.data.refresh);
                dispatch(setUser(username));

                const assignmentsRes = await api.get("/api/assignments/pending/");
                const assignments = assignmentsRes.data.pending_assignments;
                console.log("Pending assignments from server:", assignments);
                // Save assignments to Redux so the "Pending Assignments" tab appears.
                // Don't pop a modal here — let the student choose to do them via the tab.
                dispatch(setPendingAssignments(assignments ?? []));
                navigate("/");
            } else {
                navigate("/login")
            }
        } catch (error) {
            // What the server says is wrong (e.g. the username is taken), if it's that kind of error.
            const { status, data } = (error as any).response ?? {};
            alert(method === "register" && status === 400 && data ? Object.values(data).flat().join("\n") : error)
        } finally {
            setLoading(false)
        }
    };

    /*
{
  "assignment_id": 7,
  "quiz_id": 11,
  "category_id": 1,
  "quiz_name": "Quiz 1",
  "assigned_at": "2026-06-08T19:29:12.279087Z"
}
    */

    return (
        <>
            <form onSubmit={handleSubmit} className="mx-auto mt-24 flex w-[90%] max-w-sm flex-col gap-4 rounded-xl border border-gray-200 bg-white p-8 shadow-lg">
                <h1 className="text-center text-2xl font-bold text-gray-800">{name}</h1>
                <input
                    className={inputClass}
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Username"
                />
                {method === "register" && (
                    <input
                        className={inputClass}
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Email"
                    />
                )}
                <input
                    className={inputClass}
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                />
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
                    <input
                        type="checkbox"
                        checked={showPassword}
                        onChange={(e) => setShowPassword(e.target.checked)}
                    />
                    Show password
                </label>
                {loading && <LoadingIndicator />}
                <button className={`${buttonClass} bg-blue-600 enabled:hover:bg-blue-700`} type="submit" disabled={closed}>
                    {name}
                </button>
                {method === "login" && (
                    <button
                        className={`${buttonClass} mt-4 bg-green-600 enabled:hover:bg-green-700`}
                        type="button"
                        disabled={!REGISTRATION_OPEN}
                        onClick={() => navigate("/register")}
                    >
                        Register
                    </button>
                )}
                {!REGISTRATION_OPEN && (
                    <p className="-mt-2 text-center text-sm text-gray-600">Registration is not available at the moment.</p>
                )}
            </form>
        </>
    );
}

export default Form

/*
How it redux-persist works with localStorage under the hood
When you call dispatch(setUser(name)), the data travels through this cycle:

Action Dispatched: Your component sends the name.

Reducer Updates: The userSlice updates the state in memory.

Persist Middleware: redux-persist notices the change in the user slice.

Storage: It writes the new state to localStorage.

On Refresh: When the page reloads, the PersistGate reads from localStorage and 
pushes the data back into Redux before your app finishes loading.

Verifying the Data
You can check if this is working by opening your browser's Developer Tools:

Go to the Application tab.

Select Local Storage on the left.

You should see a key named persist:root. If you look at the value, you'll see your user object serialized as a string.


*/
