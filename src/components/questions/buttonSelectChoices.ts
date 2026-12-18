// The buttons of a Button Select question (format 3), from its content. Decided per question: content
// with a "|" anywhere is split on "|" only (spaces around each choice trimmed), so choices can contain
// slashes ("/iz/ | /haz/", "1/2 | 3/4"); otherwise it's split on "/", exactly as before ("cat/dog/bird").
// The answer is the clicked button's text, so the answer key is written as shown ("/haz/").
export function buttonSelectChoices(content: string): string[] {
  return content.includes('|')
    ? content.split('|').map((c) => c.trim()).filter(Boolean)
    : content.split('/')
}
