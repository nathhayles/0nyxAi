// Why the admin credit-grant "+" button is disabled, in words, or null when the
// grant can be sent. Mirrors the server's rules (routes/admin.js): whole
// credits 1-100000 and a note.
export function grantBlockReason(amount, note, granting) {
  if (granting) return "Granting...";
  const text = String(amount ?? "").trim();
  const n = Number(text);
  const amountOk = text !== "" && Number.isInteger(n) && n >= 1 && n <= 100000;
  const noteOk = !!String(note ?? "").trim();
  if (!amountOk && !noteOk && text === "") return "Enter an amount and add a note";
  if (!amountOk) return "Enter a whole number of credits (1-100000)";
  if (!noteOk) return "Add a note";
  return null;
}
