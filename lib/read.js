import { geminiJSON } from "./gemini.js";
import { FIXED, KINDS, NOTE_NAMES, READ_SYSTEM } from "./prompts.js";
import { listKey, same } from "./dedupe.js";

/**
 * The list an item goes in: fixed for books, courses and the like; for topics,
 * the AI's name, matched to one you already have when it's the same list.
 */
function pickList(kind, name, lists) {
  if (FIXED.includes(kind)) return NOTE_NAMES[kind];
  let n = typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, 40) : "";
  if (!/\p{L}/u.test(n)) return NOTE_NAMES[kind] ?? NOTE_NAMES.other;
  const existing = lists.find((l) => listKey(l) === listKey(n));
  if (existing) return existing;
  if (!/^\p{Extended_Pictographic}/u.test(n)) n = `${(NOTE_NAMES[kind] ?? NOTE_NAMES.other).split(" ")[0]} ${n}`;
  lists.push(n);
  return n;
}

const s = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"];

/** Is this base64 really a picture? Check the first bytes for a JPEG, PNG, WebP or HEIC header. */
function looksLikeImage(base64) {
  const head = Buffer.from(base64.slice(0, 24), "base64");
  if (head.length < 12) return false;
  const hex = head.toString("hex");
  return hex.startsWith("ffd8ff") || hex.startsWith("89504e47") || (head.toString("latin1", 0, 4) === "RIFF" && head.toString("latin1", 8, 12) === "WEBP") || head.toString("latin1", 4, 8) === "ftyp";
}

/** Screenshots arrive as a picture ({mimeType, base64}) or as text read on the phone ({text}). */
export function validShots(list, max) {
  if (!Array.isArray(list) || !list.length) return null;
  const shots = list.slice(0, max).map((x, i) => {
    const id = s(String(x?.id ?? i), 40) || String(i);
    if (typeof x?.text === "string") return { id, text: x.text.slice(0, 8000) };
    return { id, mimeType: x?.mimeType, base64: x?.base64 };
  });
  const ok = shots.every((x) => (x.text !== undefined ? x.text.trim().length > 0 || true : IMAGE_TYPES.includes(x.mimeType) && typeof x.base64 === "string" && x.base64.length < 2_500_000 && looksLikeImage(x.base64)));
  return ok ? shots : null;
}

/**
 * Read a few screenshots in one AI call. Each screenshot can hold many items
 * (a comment thread with eight book recommendations is eight items). Items
 * already saved, or repeated across screenshots, are dropped.
 */
export async function readScreenshots(shots, known = [], lists = [], opts = {}) {
  lists = [...new Set([...Object.values(NOTE_NAMES), ...lists])];
  const parts = [{ text: `Your lists:\n${lists.slice(0, 120).join("\n")}` }];
  if (known.length) parts.push({ text: `Already saved (skip these):\n${known.slice(0, 400).join("\n")}` });
  for (const shot of shots) {
    if (shot.text !== undefined) parts.push({ text: `Screenshot id: ${shot.id} (text read from it on the phone):\n${shot.text || "(no text found)"}` });
    else {
      parts.push({ text: `Screenshot id: ${shot.id}` });
      parts.push({ image: { mimeType: shot.mimeType, base64: shot.base64 } });
    }
  }
  parts.push({ text: "Make the notes for each screenshot above." });
  // Text read on the phone is simple to sort, so it uses the faster, cheaper model.
  const textOnly = shots.every((x) => x.text !== undefined);
  const answer = await geminiJSON(READ_SYSTEM, parts, opts.model ? { model: opts.model, timeout: opts.timeout, deadline: opts.deadline } : textOnly ? { model: process.env.GEMINI_TEXT_MODEL || "gemini-3.5-flash-lite" } : {});
  const byId = new Map((Array.isArray(answer.screenshots) ? answer.screenshots : []).map((x) => [String(x?.id), x]));

  const seen = [...known];
  return shots.map((shot) => {
    const x = byId.get(shot.id) ?? {};
    const items = [];
    let repeats = 0;
    for (const it of Array.isArray(x.items) ? x.items.slice(0, 30) : []) {
      const title = s(it?.title, 140);
      if (!title) continue;
      // The AI skips repeats too; this catches any it missed.
      if (seen.some((t) => same(t, title))) {
        repeats++;
        continue;
      }
      seen.push(title);
      const url = s(it?.url, 400);
      const kind = KINDS.includes(it?.kind) ? it.kind : "other";
      items.push({ kind, list: pickList(kind, it?.list, lists), title, note: s(it?.note, 400), url: /^https?:\/\/\S+$/i.test(url) ? url : "" });
    }
    const sensitive = x.sensitive === true;
    const throwaway = sensitive && x.throwaway === true;
    return {
      id: shot.id,
      items: sensitive ? [] : items,
      repeats,
      sensitive,
      throwaway,
      // Private screenshots are kept; only used one-time codes go on the delete list.
      delete: sensitive ? throwaway : x.delete !== false,
      nothing: !sensitive && x.nothing === true && !items.length && !repeats,
      read: byId.has(shot.id),
    };
  });
}
