// Same file as lib/dedupe.js (the server uses that one). Keep the two in sync.
/** Matching "the same thing" across screenshots and past notes, without the AI. */

export function normalize(title) {
  return String(title ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+by\s+.*$/, "") // "Atomic Habits by James Clear" → "atomic habits"
    .replace(/[:\-–—(].*$/, (m) => (m.length > 30 ? "" : m)) // drop long subtitles
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^(the|a|an) /, "")
    .trim();
}

/** Two titles are the same thing if they normalize equal, or one is a long-enough prefix of the other. */
export function same(a, b) {
  const x = normalize(a);
  const y = normalize(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  return short.length >= 8 && long.startsWith(`${short} `);
}

/** Titles from a note written by Unsnap ("📚 Atomic Habits: by James Clear") or any plain list. */
export function titlesFromNote(text) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s•\-*·\d.)]*/, "").replace(/^\p{Extended_Pictographic}️?\s*/u, ""))
    .map((line) => (line.includes(": ") ? line.slice(0, line.indexOf(": ")) : line))
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && t.length < 160);
}

/** List names in your notes: lines like "📚 Books" or "🧠 DSA patterns" (an emoji, then a few words, not a "•" item). */
export function listsFromNote(text) {
  const names = String(text ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^\p{Extended_Pictographic}/u.test(l) && !l.includes(": ") && l.length <= 40);
  return [...new Set(names)];
}

/** "dsa patterns" and "🧠 DSA Patterns" are the same list. */
export const listKey = (name) => String(name ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim().toLowerCase();
