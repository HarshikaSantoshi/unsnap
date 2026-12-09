import { sampleFiles } from "/samples.js";
import { listKey, same } from "/dedupe.js";

const $ = (s) => document.querySelector(s);
// Same names as the notes the Shortcut keeps (lib/prompts.js NOTE_NAMES).
const KIND = {
  book: ["📚", "Books"],
  wattpad: ["📖", "Wattpad"],
  course: ["🎓", "Courses"],
  watch: ["🎬", "To watch"],
  tool: ["🧰", "Apps & tools"],
  tip: ["💡", "Tips"],
  link: ["🔗", "Links"],
  product: ["🛍️", "To buy"],
  recipe: ["🍳", "Recipes"],
  place: ["📍", "Places"],
  quote: ["💬", "Quotes"],
  event: ["📅", "Events"],
  job: ["💼", "Jobs"],
  code: ["💻", "Code"],
  receipt: ["🧾", "Receipts"],
  contact: ["👤", "People"],
  other: ["📝", "Other"],
};
const ORDER = Object.keys(KIND);
const FIXED_ORDER = ORDER.map((k) => `${KIND[k][0]} ${KIND[k][1]}`);
const listOf = (it) => it.list || `${KIND[it.kind][0]} ${KIND[it.kind][1]}`;

/** Lists in a sensible order: the usual ones first, then your topic lists, biggest first. */
function orderLists(names, counts) {
  return [...names].sort((a, b) => {
    const ia = FIXED_ORDER.indexOf(a);
    const ib = FIXED_ORDER.indexOf(b);
    if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    return (counts[b] ?? 0) - (counts[a] ?? 0) || a.localeCompare(b);
  });
}

// Your topic lists, remembered in this browser so new screenshots reuse them.
const LISTS_KEY = "unsnap:lists";
function savedLists() {
  try {
    return JSON.parse(localStorage.getItem(LISTS_KEY) || "[]");
  } catch {
    return [];
  }
}
function rememberLists(names) {
  try {
    const all = savedLists();
    for (const n of names) if (!all.some((x) => listKey(x) === listKey(n))) all.push(n);
    localStorage.setItem(LISTS_KEY, JSON.stringify(all.slice(-200)));
  } catch {}
}
const BATCH = 3; // screenshots per request
const PARALLEL = 2; // requests at once

// What you've already saved from earlier screenshots, in this browser, so it isn't repeated.
const SAVED_KEY = "unsnap:saved";
function savedTitles() {
  try {
    return JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
  } catch {
    return [];
  }
}
function remember(titles) {
  try {
    const all = savedTitles();
    for (const t of titles) if (!all.some((x) => same(x, t))) all.push(t);
    localStorage.setItem(SAVED_KEY, JSON.stringify(all.slice(-2000)));
  } catch {}
}

/** Every screenshot: { id, file, thumb, status: queued|reading|done|error, items: [{kind, title, note, url, removed}], repeats } */
const shots = [];
let filter = "all";
let queue = [];
let running = 0;
let nextId = 1;

// ---------------------------------------------------------------------------
// choosing screenshots

$("#files").addEventListener("change", (e) => {
  add([...e.target.files]);
  e.target.value = "";
});
$("#add-more").addEventListener("click", () => $("#files").click());
$("#drop").addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && $("#files").click());
for (const ev of ["dragenter", "dragover"]) $("#drop").addEventListener(ev, (e) => (e.preventDefault(), $("#drop").classList.add("over")));
for (const ev of ["dragleave", "drop"]) $("#drop").addEventListener(ev, () => $("#drop").classList.remove("over"));
$("#drop").addEventListener("drop", (e) => {
  e.preventDefault();
  add([...e.dataTransfer.files].filter((f) => f.type.startsWith("image/") || /\.(heic|png|jpe?g|webp)$/i.test(f.name)));
});
$("#sample").addEventListener("click", async () => add(await sampleFiles()));
$("#reset").addEventListener("click", () => {
  if (!confirm("Clear everything and start over?")) return;
  shots.forEach((s) => URL.revokeObjectURL(s.thumb));
  shots.length = 0;
  queue = [];
  render();
  $("#work").hidden = true;
  $("#start").hidden = false;
});

function add(files) {
  if (!files.length) return;
  // newest first, like the Screenshots album
  files.sort((a, b) => b.lastModified - a.lastModified);
  for (const file of files) {
    const s = { id: `s${nextId++}`, file, thumb: URL.createObjectURL(file), status: "queued" };
    shots.push(s);
    queue.push(s);
  }
  shots.sort((a, b) => b.file.lastModified - a.file.lastModified);
  $("#start").hidden = true;
  $("#work").hidden = false;
  render();
  pump();
}

// ---------------------------------------------------------------------------
// reading, a few at a time

/** Shrink a screenshot on the device: long side 1600px, JPEG. Text stays readable, uploads stay small. */
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bitmap.width * scale);
  c.height = Math.round(bitmap.height * scale);
  c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close?.();
  const url = c.toDataURL("image/jpeg", 0.82);
  return { mimeType: "image/jpeg", base64: url.slice(url.indexOf(",") + 1) };
}

function pump() {
  while (running < PARALLEL && queue.length) {
    const batch = queue.splice(0, BATCH);
    running++;
    readBatch(batch).finally(() => {
      running--;
      pump();
      render();
    });
  }
  render();
}

async function readBatch(batch) {
  batch.forEach((s) => (s.status = "reading"));
  render();
  const images = [];
  for (const s of batch) {
    try {
      images.push({ id: s.id, ...(await shrink(s.file)) });
    } catch {
      Object.assign(s, { status: "error", error: "This browser can't open that picture (HEIC?). Try Safari, or export it as JPEG." });
    }
  }
  if (!images.length) return;
  try {
    // what to skip: things saved before, and things already found in this session
    const known = [...savedTitles(), ...allItems().map((it) => it.title)].slice(-400);
    const lists = [...new Set([...savedLists(), ...allItems().map(listOf)])];
    const res = await fetch("/api/read", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ images, known, lists }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || (res.status === 504 ? "The AI was slow. Try again." : "Couldn't read these."));
    for (const shot of data.screenshots) {
      const s = batch.find((x) => x.id === shot.id);
      if (!s) continue;
      // batches run side by side, so the other one may have just found the same thing
      const items = [];
      for (const it of shot.items) {
        if ([...allItems(), ...items].some((x) => same(x.title, it.title))) shot.repeats++;
        else items.push(it);
      }
      Object.assign(s, shot, { items, status: "done" });
      rememberLists(items.map(listOf));
    }
  } catch (e) {
    for (const s of batch) if (s.status === "reading") Object.assign(s, { status: "error", error: e.message });
    if (/used up|this hour/.test(e.message)) {
      // stop sending more; leave the rest queued so "Retry" can pick them up later
      queue.forEach((s) => Object.assign(s, { status: "error", error: e.message }));
      queue = [];
    }
  }
}

function retry(s) {
  Object.assign(s, { status: "queued", error: "" });
  queue.push(s);
  pump();
}

// ---------------------------------------------------------------------------
// showing it

const done = () => shots.filter((s) => s.status === "done");
/** Every item found so far (private screenshots never contribute any). */
const allItems = () => shots.flatMap((s) => (s.status === "done" && !s.sensitive ? s.items ?? [] : []));
/** Items going into your notes. */
const keepers = () => allItems().filter((it) => !it.removed);

function render() {
  const total = shots.length;
  const finished = shots.filter((s) => s.status === "done" || s.status === "error").length;
  const reading = total - finished;
  $("#progress-text").textContent = reading ? `Reading ${finished + 1}–${Math.min(total, finished + BATCH * PARALLEL)} of ${total}…` : `Read all ${total} screenshot${total === 1 ? "" : "s"}`;
  $("#bar").style.width = `${total ? (finished / total) * 100 : 0}%`;

  const notes = keepers();
  // private screenshots are kept; only used one-time codes join the delete list
  const deletable = done().filter((s) => (s.sensitive ? s.throwaway : s.delete || s.nothing));
  const sensitive = done().filter((s) => s.sensitive);
  const repeats = done().reduce((n, s) => n + (s.repeats || 0), 0);
  $("#summary").replaceChildren(
    ...[
      [notes.length, `notes from ${done().length} screenshot${done().length === 1 ? "" : "s"}`],
      [deletable.length, "screenshots safe to delete"],
      ...(repeats ? [[repeats, "repeats skipped"]] : []),
      ...(sensitive.length ? [[sensitive.length, "with private info"]] : []),
    ].map(([n, label]) => {
      const d = document.createElement("div");
      d.className = "stat";
      d.innerHTML = `<b>${n}</b><span>${label}</span>`;
      return d;
    }),
  );
  $("#export").hidden = !notes.length;
  renderNoteButtons();

  // filters by list
  const counts = {};
  for (const it of notes) counts[listOf(it)] = (counts[listOf(it)] ?? 0) + 1;
  const lists = orderLists(Object.keys(counts), counts);
  if (filter !== "all" && !counts[filter]) filter = "all";
  const chips = [["all", `All screenshots · ${total}`], ...lists.map((l) => [l, `${l} · ${counts[l]}`])];
  $("#filters").replaceChildren(
    ...chips.map(([key, label]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "filter";
      b.textContent = label;
      b.setAttribute("aria-pressed", String(filter === key));
      b.addEventListener("click", () => ((filter = key), render()));
      return b;
    }),
  );

  // cards
  // "All" shows each screenshot with what came out of it; a kind shows just those items.
  if (filter === "all") $("#cards").replaceChildren(...shots.map((s) => card(s)));
  else $("#cards").replaceChildren(...shots.filter((s) => s.status === "done" && s.items.some((it) => listOf(it) === filter && !it.removed)).map((s) => card(s, filter)));

  // the delete list, in Screenshots-album order
  $("#delete-panel").hidden = !deletable.length || reading > 0;
  $("#delete-count").textContent = `· ${deletable.length}`;
  $("#delete-grid").replaceChildren(
    ...deletable.map((s) => {
      const img = document.createElement("img");
      img.src = s.thumb;
      img.alt = s.items?.[0]?.title || "Screenshot";
      img.loading = "lazy";
      return img;
    }),
  );
}

function card(s, only) {
  const li = document.createElement("li");
  li.className = `card${s.status === "done" ? "" : " reading"}`;
  const img = document.createElement("img");
  img.className = "thumb";
  img.src = s.thumb;
  img.alt = "";
  img.loading = "lazy";
  const body = document.createElement("div");
  li.append(img, body);

  if (s.status !== "done") {
    const p = document.createElement("p");
    p.className = "note";
    p.textContent = s.status === "error" ? s.error : s.status === "reading" ? "Reading…" : "Waiting…";
    body.append(p);
    if (s.status === "error") {
      const b = document.createElement("button");
      b.className = "btn ghost";
      b.type = "button";
      b.textContent = "Retry";
      b.style.marginTop = "0.4rem";
      b.addEventListener("click", () => retry(s));
      body.append(b);
    }
    return li;
  }

  const items = (s.items ?? []).filter((it) => !it.removed && (!only || listOf(it) === only));
  if (s.sensitive) {
    const p = document.createElement("p");
    p.className = "note";
    p.textContent = s.throwaway
      ? "A one-time code. It's useless once used, so it's on the delete list. Nothing from it goes in your notes."
      : "Private info (a card, an ID, a message…). It stays in your Photos, and nothing from it goes in your notes.";
    body.append(p);
  } else if (!items.length) {
    const p = document.createElement("p");
    p.className = "note";
    p.textContent = s.repeats ? `Everything here is already in your notes (${s.repeats} repeat${s.repeats === 1 ? "" : "s"}).` : "Nothing worth keeping here.";
    body.append(p);
  }

  const ul = document.createElement("ul");
  ul.className = "items";
  for (const it of items) {
    const row = document.createElement("li");
    row.className = "item";
    const kind = document.createElement("span");
    kind.className = "kind";
    kind.textContent = listOf(it);
    const h = document.createElement("h3");
    h.textContent = it.title;
    const note = document.createElement("p");
    note.className = "note";
    note.textContent = it.note;
    row.append(kind, h, note);
    if (it.url) {
      const a = document.createElement("a");
      a.className = "url";
      a.href = it.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = it.url;
      row.append(a);
    }
    const actions = document.createElement("div");
    actions.className = "card-actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "Edit";
    edit.addEventListener("click", () => {
      const ta = document.createElement("textarea");
      ta.className = "edit";
      ta.value = it.note;
      note.replaceWith(ta);
      ta.focus();
      ta.addEventListener("blur", () => ((it.note = ta.value.trim()), render()));
      ta.addEventListener("keydown", (e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), ta.blur()));
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Leave out";
    remove.addEventListener("click", () => ((it.removed = true), render()));
    actions.append(edit, remove);
    row.append(actions);
    ul.append(row);
  }
  body.append(ul);

  const tags = document.createElement("div");
  tags.className = "tags";
  const tag = (cls, text) => {
    const t = document.createElement("span");
    t.className = `tag ${cls}`;
    t.textContent = text;
    tags.append(t);
  };
  if (s.sensitive) tag("sens", s.throwaway ? "🔒 One-time code: safe to delete" : "🔒 Private: kept in Photos");
  else if (s.nothing || s.delete) tag("del", "✓ Screenshot safe to delete");
  else tag("keep", "Keep the picture");
  if (s.repeats && items.length) tag("rep", `${s.repeats} already in your notes`);
  if (!s.nothing) {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "tag-btn";
    toggle.textContent = s.delete ? "Keep the picture instead" : "Mark safe to delete";
    toggle.addEventListener("click", () => {
      s.delete = !s.delete;
      if (s.sensitive) s.throwaway = s.delete; // you decide for private ones too
      render();
    });
    tags.append(toggle);
  }
  body.append(tags);
  return li;
}

// ---------------------------------------------------------------------------
// the notes: text, Apple Notes, a doc, Markdown

const today = () => new Date().toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });

/** Notes grouped into lists: [["📚 Books", items], ["🧠 DSA patterns", items], …] */
function grouped() {
  const groups = new Map();
  for (const it of keepers()) {
    const l = listOf(it);
    if (!groups.has(l)) groups.set(l, []);
    groups.get(l).push(it);
  }
  const counts = Object.fromEntries([...groups].map(([l, items]) => [l, items.length]));
  return orderLists(groups.keys(), counts).map((l) => [l, groups.get(l)]);
}

function asText() {
  const out = [`From my screenshots · ${today()}`, ""];
  for (const [k, items] of grouped()) {
    out.push(k);
    for (const s of items) out.push(`• ${s.title}: ${s.note}${s.url && !s.note.includes(s.url) ? ` ${s.url}` : ""}`);
    out.push("");
  }
  return out.join("\n").trim();
}

function asMarkdown() {
  const out = [`# From my screenshots`, `_${today()}_`, ""];
  for (const [k, items] of grouped()) {
    out.push(`## ${k}`, "");
    for (const s of items) out.push(`- **${s.url ? `[${s.title}](${s.url})` : s.title}**: ${s.note}`);
    out.push("");
  }
  return out.join("\n");
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** A Word-compatible document (opens in Word, Pages and Google Docs). */
function asDoc() {
  let body = `<h1>From my screenshots</h1><p style="color:#777">${esc(today())}</p>`;
  for (const [k, items] of grouped()) {
    body += `<h2>${esc(k)}</h2><ul>`;
    for (const s of items) body += `<li><b>${s.url ? `<a href="${esc(s.url)}">${esc(s.title)}</a>` : esc(s.title)}</b>: ${esc(s.note)}</li>`;
    body += "</ul>";
  }
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>From my screenshots</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:12pt;line-height:1.4}h1{font-size:22pt}h2{font-size:15pt;margin-top:18pt}li{margin-bottom:6pt}</style></head><body>${body}</body></html>`;
}

function download(text, name, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * One growing note per category. On iPhone, iPad and Mac the share sheet can
 * add to an existing note, so the first time a category is shared from this
 * device it starts with its heading ("📚 Books"); after that, just the new lines.
 */
const SHARED_KEY = "unsnap:shared-kinds";
function sharedKinds() {
  try {
    return new Set(JSON.parse(localStorage.getItem(SHARED_KEY) || "[]"));
  } catch {
    return new Set();
  }
}
function markShared(kind) {
  try {
    const set = sharedKinds();
    set.add(kind);
    localStorage.setItem(SHARED_KEY, JSON.stringify([...set]));
  } catch {}
}

function kindLines(items) {
  return items.map((it) => `• ${it.title}${it.note ? `: ${it.note}` : ""}${it.url && !it.note.includes(it.url) ? ` ${it.url}` : ""}`).join("\n");
}

function renderNoteButtons() {
  const box = $("#note-buttons");
  if (!box) return;
  box.replaceChildren(
    ...grouped().map(([k, items]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn";
      b.textContent = `${k} · ${items.length}`;
      b.addEventListener("click", async () => {
        const first = !sharedKinds().has(k);
        const text = `${first ? `${k}\n` : ""}${kindLines(items)}`;
        if (navigator.share) {
          try {
            await navigator.share({ text });
            markShared(k);
            remember(items.map((it) => it.title));
            b.textContent = `✓ Added to ${k}`;
            return;
          } catch (e) {
            if (e?.name === "AbortError") return;
          }
        }
        if (await copy(text)) {
          markShared(k);
          remember(items.map((it) => it.title));
          toast(`Copied. Paste it at the end of your ${k} note.`);
        }
      });
      return b;
    }),
  );
}

/** Once notes leave the page, remember them, so the next batch doesn't repeat them. */
const saved = () => remember(keepers().map((it) => it.title));

$("#copy").addEventListener("click", async () => {
  if (await copy(asText())) {
    saved();
    toast("Copied! Paste it anywhere.");
  } else toast("Couldn't copy. Try Markdown instead.");
});
$("#md").addEventListener("click", () => (download(asMarkdown(), "unsnap-notes.md", "text/markdown"), saved()));
$("#doc").addEventListener("click", () => (download(asDoc(), "unsnap-notes.doc", "application/msword"), saved()));
$("#notes").addEventListener("click", async () => {
  const text = asText();
  // On iPhone, iPad and Mac, the share sheet has Notes in it.
  if (navigator.share) {
    try {
      await navigator.share({ title: "From my screenshots", text });
      saved();
      return;
    } catch (e) {
      if (e?.name === "AbortError") return;
    }
  }
  if (await copy(text)) {
    saved();
    toast("Copied. Open Notes and paste it in a new note.");
  } else toast("Use Copy text, then paste into Notes.");
});

function toast(text) {
  const t = $("#toast");
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 2600);
}

// leaving mid-way loses the notes, so ask first
addEventListener("beforeunload", (e) => {
  if (keepers().length) e.preventDefault();
});
