import { readScreenshots, validShots } from "../lib/read.js";
import { listsFromNote, titlesFromNote } from "../lib/dedupe.js";
import { allowHourly, allowToday } from "../lib/limit.js";
import { clientIp, readBody, send } from "../lib/http.js";


/**
 * For the iPhone Shortcut: one screenshot in, new note lines out.
 * Send { text } (read on the phone with "Extract Text from Image", so the
 * picture never leaves it) or { image, mimeType } (base64), plus { note }: the
 * current text of the Apple Note, so things already in it are skipped.
 * Send { note } as the text of all your Unsnap notes, so things already in them are skipped.
 * Returns:
 *   notes: [{ name: "📚 Books", lines: "• Atomic Habits: James Clear" }]  one entry per note to add to
 *   deleteText: "yes" or "no", summary: "Added 2 books, 1 course"
 */
export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." });
  try {
    const body = await readBody(req, 4_200_000);
    const shot =
      typeof body.text === "string"
        ? { id: "1", text: body.text }
        : { id: "1", mimeType: body.mimeType || "image/jpeg", base64: String(body.image ?? "").replace(/^data:[^,]+,/, "").replace(/\s+/g, "") };
    const shots = validShots([shot], 1);
    if (!shots) return send(res, 400, { error: "Send “text” (from Extract Text from Image) or one screenshot as base64 in “image”." });
    if (typeof body.text === "string" && !body.text.trim()) return send(res, 200, { line: "", count: 0, delete: false, deleteText: "no", note: "No text found; kept the screenshot." });
    // Your own key (OWNER_KEY on Vercel, "key" in the Shortcut) gets big limits for
    // clearing a backlog; everyone else shares the public limits.
    const owner = Boolean(process.env.OWNER_KEY) && String(body.key ?? "") === process.env.OWNER_KEY;
    if (owner) {
      if (!(await allowToday("owner", Number(process.env.OWNER_PER_DAY || 5000)))) return send(res, 429, { error: "You've reached today's limit. Run it again tomorrow to continue." });
    } else {
      if (!(await allowHourly("shortcut", clientIp(req), 150))) return send(res, 429, { error: "Too many this hour. Try again in a while." });
      if (!(await allowToday("shots", Math.ceil(Number(process.env.SCREENSHOTS_PER_DAY || 1500) / 6)))) return send(res, 429, { error: "Today's free reading is used up. Try again tomorrow." });
    }
    const noteText = String(body.note ?? "").slice(0, 60_000);
    const lists = listsFromNote(noteText);
    const known = titlesFromNote(noteText).filter((t) => !lists.some((l) => l.endsWith(t)));
    const [x] = await readScreenshots(shots, known, lists);
    const items = x.sensitive ? [] : x.items;
    // one growing note per kind: "📚 Books", "📖 Wattpad", "🎓 Courses"…
    const groups = new Map();
    for (const it of items) {
      const name = it.list;
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(`• ${it.title}${it.note ? `: ${it.note}` : ""}${it.url && !it.note.includes(it.url) ? ` ${it.url}` : ""}`);
    }
    // "match" is the list name without emoji ("Places"): the Shortcut's Find Notes
    // searches with it, because Notes search doesn't match emoji reliably.
    const notes = [...groups].map(([name, lines]) => ({ name, match: name.replace(/[^\p{L}\p{N} '&-]/gu, "").replace(/\s+/g, " ").trim() || name, lines: lines.join("\n") }));
    const summary = notes.length ? `Added ${notes.map((n) => `${n.lines.split("\n").length} to ${n.name}`).join(", ")}` : x.repeats ? "Nothing new: already in your notes" : "Nothing new";
    // private screenshots are kept; used one-time codes are deleted
    // With text only, the AI can't see the picture (a family photo, a cake that says
    // "Happy Birthday", a FaceTime call), so it only deletes a screenshot once what it
    // was for is safely in your notes (new or already there), or it's a used one-time code.
    const saved = items.length > 0 || x.repeats > 0;
    const textOnly = typeof body.text === "string";
    const del = x.sensitive ? x.throwaway : textOnly ? saved && x.delete !== false : x.delete || x.nothing;
    // "deleteText" is "yes" or "no", which is easier to check in a Shortcut than a true/false value.
    return send(res, 200, { notes, count: items.length, repeats: x.repeats, summary, delete: del, deleteText: del ? "yes" : "no", sensitive: x.sensitive });
  } catch (e) {
    return send(res, e.status ?? 500, { error: e.status ? e.message : "Couldn't read that one." });
  }
}
