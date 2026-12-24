// The "Send To Students" buttons (Phonics, IPA, Azure, and Shadowing's two): orange until there's something to
// send, then green. Not faded when disabled, so the text stays readable.
export const sendButtonClass = (ready: boolean) =>
  `px-3 py-1.5 rounded text-white font-medium ${
    ready ? "bg-green-600 hover:bg-green-700" : "bg-orange-600 cursor-not-allowed"
  }`;
