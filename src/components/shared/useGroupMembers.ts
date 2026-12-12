import { useEffect, useState } from 'react';
import api from '../../api';
import { useUserConnections } from '../context/UserConnectionsContext';

// The usernames in the logged-in user's group (Django /api/me/group_members/; users with no group
// get the others with no group), so lists of online users show only those. null until known, or if
// the request fails: show everyone then. Asked again whenever the online list changes or
// someone's group was changed. Used by the online bar (MessageController) and the student's
// ScoreBoard.
export function useGroupMembers(enabled = true): Set<string> | null {
    const { userRows, groupsVersion } = useUserConnections();
    const [members, setMembers] = useState<Set<string> | null>(null);
    const onlineNames = userRows.map((u) => u.name).join('\n');
    useEffect(() => {
        if (!enabled) return;
        let cancelled = false;
        api.get('/api/me/group_members/')
            .then((res) => { if (!cancelled) setMembers(new Set(res.data.usernames ?? [])); })
            .catch(() => { if (!cancelled) setMembers(null); });
        return () => { cancelled = true; };
    }, [onlineNames, groupsVersion, enabled]);
    return enabled ? members : null;
}

// Keeps the rows whose name is in members (all of them when members is null).
export const inGroup = <T extends { name: string }>(rows: T[], members: Set<string> | null): T[] =>
    members ? rows.filter((r) => members.has(r.name)) : rows;
