import { readScreenshots } from "../lib/read.js";
import { listKey, listsFromNote, same, titlesFromNote } from "../lib/dedupe.js";
import { allowHourly, allowToday } from "../lib/limit.js";
import { clientIp, readBody, send } from "../lib/http.js";

/**
 * For the iPhone Shortcut: a whole run in one request, so there's one round trip
 * (and one permission prompt) instead of one per screenshot.
 *
 * Send:
 *   texts: the text of every screenshot, each one starting with a line "~~~"
 *          (the Shortcut puts "~~~" above each "Extract Text from Image" result,
 *          so a screenshot with no text still counts and the order stays right)
 *   notes: the bodies of the notes in your Unsnap folder, joined with "~~~~~",
 *          in the same order as the Shortcut's "Find Notes" result
 *   names: the names of those notes, joined with "~~~~~" in the same order
 *   key:   your OWNER_KEY, for the big daily limit
 *
 * Get back:
 *   notes:  [{ name, isNew: "yes"|"no", at, lines }]  one entry per list. "at" is the
 *           note's position in your Find Notes result (1, 2, 3…), so the Shortcut can
 *           append to it without searching Notes (search misses brand-new notes).
 *   delete: [1, 4, 5]  positions of the screenshots that are safe to delete
 *   doneThrough: how many screenshots (from the start) were handled. Usually all of
 *           them; if time ran out, the rest are left for the next run, so the
 *           Shortcut bookmarks screenshot number doneThrough, not the last one.
 *   count, summary, ok: "yes"
 */

// Fewer calls than one per screenshot, so it can use the stronger model, which
// catches every item in long lists (the lite model sometimes skipped some).
const PER_CALL = 8; // screenshots per AI call
const AT_ONCE = 5; // AI calls running together
// The Shortcut gives up on a request after about a minute, so a run answers within
// this many seconds, with whatever it finished. The rest is read on the next run.
const BUDGET = Number(process.env.BATCH_SECONDS || 48) * 1000;
const MAX = 150; // screenshots per request

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." });
  try {
    const started = Date.now();
    const body = await readBody(req, 4_200_000);
    const texts = String(body.texts ?? "")
      .replace(/\r/g, "")
      .split(/^\s*~~~\s*$/m)
      .slice(1) // anything before the first "~~~" isn't a screenshot
      .map((t) => t.trim().slice(0, 8000));
    if (!texts.length) return send(res, 400, { error: "Send “texts”: each screenshot's text, with a line “~~~” above each one." });
    if (texts.length > MAX) return send(res, 400, { error: `That's ${texts.length} screenshots. Send up to ${MAX} per run.` });

    // Forgiving about what iPhones do to typed text: spaces, a trailing return, a
    // capitalized first letter, a dash turned into a long dash.
    const tidy = (k) => String(k ?? "").normalize("NFKC").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s+/g, "").toLowerCase();
    const serverKey = tidy(process.env.OWNER_KEY);
    const sentKey = tidy(body.key);
    const owner = Boolean(serverKey) && sentKey === serverKey;
    if (owner) {
      if (!(await allowToday("owner-runs", Math.ceil(Number(process.env.OWNER_PER_DAY || 5000) / 20)))) return send(res, 429, { error: "You've reached today's limit. Run it again tomorrow to continue." });
    } else {
      if (texts.length > 30) {
        // Say why, without ever showing the key itself.
        const why = !serverKey
          ? "OWNER_KEY isn't set on the server (add it in Vercel, then redeploy)"
          : !sentKey
            ? "the Shortcut sent no key"
            : `the key didn't match (the Shortcut sent ${sentKey.length} characters; the server's key has ${serverKey.length})`;
        return send(res, 400, { error: `Without your key, runs are limited to 30 screenshots: ${why}.` });
      }
      if (!(await allowHourly("batch", clientIp(req), 10))) return send(res, 429, { error: "Too many runs this hour. Try again in a while." });
      if (!(await allowToday("shots", Math.ceil(Number(process.env.SCREENSHOTS_PER_DAY || 1500) / 6)))) return send(res, 429, { error: "Today's free reading is used up. Try again tomorrow." });
    }

    // Your notes, in Find Notes order. A note's name is its first line.
    const bodies = String(body.notes ?? "").split("~~~~~").map((b) => b.trim());
    // "names": the notes' names, joined the same way and in the same order. Shortcuts
    // leaves a note's title out of its Body, so the names come separately; a body's
    // first line is only the fallback.
    const names = String(body.names ?? "").split("~~~~~").map((n) => n.trim());
    const noteNames = bodies.map((b, i) => names[i] || (b.split("\n").map((l) => l.trim()).find(Boolean) ?? ""));
    const allNotes = bodies.join("\n").slice(0, 200_000);
    const lists = [...new Set([...noteNames.filter((n) => /\p{L}/u.test(n)), ...listsFromNote(allNotes)])];
    const known = titlesFromNote(allNotes).filter((t) => !lists.some((l) => l.endsWith(t)));

    // Only screenshots with some text go to the AI; the rest are kept as they are.
    const shots = texts.map((text, i) => ({ id: String(i + 1), text })).filter((x) => x.text.replace(/\s/g, "").length >= 3);
    const chunks = [];
    for (let i = 0; i < shots.length; i += PER_CALL) chunks.push(shots.slice(i, i + PER_CALL));
    // A few calls at a time, starting new ones only while there's time to finish them.
    // Everything is answered in order: if part 4 didn't finish, parts 4+ are left for
    // the next run ("doneThrough" tells the Shortcut where to put its bookmark), so
    // nothing is skipped or half-written.
    const model = process.env.GEMINI_BATCH_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash";
    const deadline = started + BUDGET;
    const done = new Array(chunks.length).fill(null);
    let next = 0;
    let firstError = null;
    const worker = async () => {
      while (next < chunks.length && deadline - Date.now() > 15000) {
        const i = next++;
        try {
          done[i] = await readScreenshots(chunks[i], known, lists, { model, timeout: 40000, deadline });
        } catch (e) {
          firstError ??= e;
        }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
    let finished = 0;
    while (finished < chunks.length && done[finished]) finished++;
    if (chunks.length && !finished) throw firstError ?? Object.assign(new Error("Google's AI was too slow this time. Run it again; nothing was changed."), { status: 504 });
    // Screenshots up to (not including) the first unfinished part are handled.
    const doneThrough = finished === chunks.length ? texts.length : Number(chunks[finished][0].id) - 1;
    const results = done.slice(0, finished).flat();

    // Parallel calls can't see each other: drop repeats across them, and give the
    // same list one spelling (your existing note's name wins).
    const seen = [...known];
    const spelling = new Map(noteNames.filter(Boolean).map((n) => [listKey(n), n]));
    const groups = new Map();
    const del = [];
    for (const x of results) {
      let added = 0;
      let repeats = x.repeats;
      for (const it of x.items) {
        if (seen.some((t) => same(t, it.title))) {
          repeats++;
          continue;
        }
        seen.push(it.title);
        const k = listKey(it.list);
        if (!spelling.has(k)) spelling.set(k, it.list);
        const name = spelling.get(k);
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(`• ${it.title}${it.note ? `: ${it.note}` : ""}${it.url && !it.note.includes(it.url) ? ` ${it.url}` : ""}`);
        added++;
      }
      // With text only, the AI can't see the picture, so a screenshot is deleted only
      // once what it was for is in your notes (or it's a used one-time code).
      const saved = added > 0 || repeats > 0;
      // One the AI skipped (x.read false) is simply kept.
      const ok = x.read && (x.sensitive ? x.throwaway : saved && x.delete !== false);
      if (ok) del.push(Number(x.id));
    }

    const notes = [...groups].map(([name, lines]) => {
      const at = noteNames.findIndex((n) => listKey(n) === listKey(name)) + 1;
      return { name, isNew: at ? "no" : "yes", at, lines: lines.join("\n") };
    });
    const total = notes.reduce((n, x) => n + x.lines.split("\n").length, 0);
    const rest = texts.length - doneThrough;
    const summary = `${doneThrough} checked${rest ? ` (${rest} left for next run)` : ""} · ${total ? `${total} added to ${notes.length} list${notes.length === 1 ? "" : "s"}` : "nothing new"} · ${del.length} to delete`;
    return send(res, 200, { ok: "yes", count: texts.length, doneThrough, notes, delete: del, deleteCount: del.length, summary });
  } catch (e) {
    return send(res, e.status ?? 500, { error: e.status ? e.message : "Couldn't read that run. Run it again; nothing was changed." });
  }
}
