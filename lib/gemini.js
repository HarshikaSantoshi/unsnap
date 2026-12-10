/**
 * One small wrapper around Gemini's generateContent API that always returns JSON.
 * The model is configurable with GEMINI_MODEL, since Google renames models often.
 */

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";
// When the main model is overloaded, retry once, then use this lighter one.
const FALLBACK = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";
const BUSY = new Set([429, 500, 503]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** parts: an array of { text } and/or { image: { mimeType, base64 } } */
export async function geminiJSON(system, parts, { model, timeout = 20000, deadline = Infinity } = {}) {
  const main = model || MODEL;
  if (process.env.SHOTS_MOCK_AI === "1") return (await import("./mock-gemini.js")).mockGemini(system, parts);
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw Object.assign(new Error("GEMINI_API_KEY is not set."), { status: 500 });

  // Each attempt gets a time limit, so one slow answer can't hang the whole request.
  const request = (model, ms) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [
          {
            role: "user",
            parts: parts.map((p) => (p.image ? { inline_data: { mime_type: p.image.mimeType, data: p.image.base64 } } : { text: p.text })),
          },
        ],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
      }),
      signal: AbortSignal.timeout(ms),
    });

  // Main model, a retry after a short pause if it's busy, then the lighter fallback.
  let res;
  let body = {};
  // Main model (20 s), then the lighter fallback (20 s). Busy or slow both move on to the next try.
  // A busy answer (429) gets a pause and a second try on the same model before the fallback.
  const tries = main === FALLBACK ? [[main, 0, timeout], [main, 2500, timeout]] : [[main, 0, timeout], [main, 2500, timeout], [FALLBACK, 0, timeout]];
  let slow = false;
  for (const [m, delay, full] of tries) {
    // With a deadline (the Shortcut gives up after about a minute), never start a try
    // that can't finish in time.
    const ms = Math.min(full, deadline - Date.now() - delay - 500);
    if (ms < 4000) break;
    if (delay) await wait(delay);
    try {
      res = await request(m, ms);
    } catch (e) {
      slow = true;
      res = null;
      console.warn(`[gemini] ${m} too slow (${e?.name ?? "error"}), trying the next option…`);
      continue;
    }
    body = await res.json().catch(() => ({}));
    if (res.ok || !BUSY.has(res.status)) break;
    console.warn(`[gemini] ${m} busy (${res.status}), trying again…`);
  }
  if (!res) throw Object.assign(new Error("Google's AI is slow right now. Try again in a minute."), { status: 504 });
  if (!res.ok) {
    console.error("[gemini]", res.status, body?.error?.message);
    throw Object.assign(new Error(BUSY.has(res.status) ? "Google's AI is very busy right now. Try again in a minute." : "The AI couldn't answer just now."), { status: 502 });
  }
  const text = (body.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw Object.assign(new Error("The AI's answer wasn't valid JSON."), { status: 502 });
  }
}
