// A group of students, as Django's /english/groups/ lists it (the teacher app's Groups tab manages them).
export interface Group { id: number; name: string; group_number: number }

// The groups the teacher can send to. key is the target_group the ws-server goes by.
export const groupTargets = (groups: Group[]): { key: string; label: string }[] =>
    groups.map((g) => ({
        key: String(g.id),
        label: g.name === `Group ${g.group_number}` ? g.name : `Group ${g.group_number} (${g.name})`,
    }));
