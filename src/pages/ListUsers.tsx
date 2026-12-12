import { useState } from "react";
import api from "../api";
import type { UserRowProps } from "../components/context/UserConnectionsContext";

interface ListUsersProps {
    userRows: UserRowProps[];
    onUserNameClick: (userName: string) => void;
}

function ListUsers({ userRows, onUserNameClick }: ListUsersProps) {
    // Logout: Django revokes the student's tokens and publishes "force_logout"; the ws-server tells
    // the student's tabs (which log themselves out) and closes their connections, which takes them
    // off this list.
    const [loggingOut, setLoggingOut] = useState<string | null>(null);
    const [logoutError, setLogoutError] = useState<string | null>(null);

    const logoutUser = async (userName: string) => {
        if (!window.confirm(`Log ${userName} out?`)) return;
        setLoggingOut(userName);
        setLogoutError(null);
        try {
            await api.post("/api/force-logout/", { user_name: userName });
        } catch (err) {
            const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
            setLogoutError(`Couldn't log ${userName} out: ${message ?? "the server didn't answer."}`);
        } finally {
            setLoggingOut(null);
        }
    };

    return (
        <div className="bg-green-300 p-2 mb-2">
            <div>
                <button
                    className='bg-amber-700 text-white hover:bg-amber-900 p-1 rounded-md mb-2'
                    onClick={() => { onUserNameClick('everybody') }}
                >
                    Everybody
                </button>
            </div>
            {userRows && userRows.length > 0 &&
                userRows.map((user, index) => (
                    <div className='flex flex-row justify-start mb-2 items-center bg-green-100 px-2' key={index}>
                        <div
                            className={`text-blue-800 font-bold ${user.is_logged_in === false ? "opacity-50" : "opacity-100"
                                }`}
                        >
                            <button
                                className='bg-green-700 text-white hover:bg-green-900 p-1 rounded-md'
                                onClick={() => { onUserNameClick(user.name) }}
                            >
                                {user.name}
                            </button>
                        </div>
                        {user.name !== "teacher" && (
                            <button
                                className='ml-3 bg-red-600 text-white hover:bg-red-800 px-2 py-0.5 rounded-md text-sm disabled:opacity-50'
                                onClick={() => { void logoutUser(user.name) }}
                                disabled={loggingOut !== null}
                            >
                                {loggingOut === user.name ? "Logging out…" : "Logout"}
                            </button>
                        )}
                    </div>
                ))
            }
            {logoutError && <p className="m-0 text-sm text-red-800">{logoutError}</p>}
        </div>
    );
}

export default ListUsers;
