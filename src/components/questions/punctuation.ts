// Punctuation that stands on its own in Words Select, not in a chip: . , ? ! ; : (and runs of them, "..." or "?!").
export const isPunctuation = (token: string) => /^[.,?!;:]+$/.test(token)
