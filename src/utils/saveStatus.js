// Is the editor's status line reporting something that did not work? Those are shown in red and in full.
export const isFailure = (msg) => /^✗|\bfailed\b|\berror\b|enough credits/i.test(msg || "");
