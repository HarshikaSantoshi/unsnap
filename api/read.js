import { readScreenshots, validShots } from "../lib/read.js";
import { allowHourly, allowToday } from "../lib/limit.js";
import { clientIp, readBody, send } from "../lib/http.js";

/** The web app sends screenshots a few at a time, with the titles it already has. */
export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." });
  try {
    const body = await readBody(req, 4_200_000);
    const shots = validShots(body.images, 6);
    if (!shots) return send(res, 400, { error: "Those don't look like screenshots." });
    if (!(await allowHourly("read", clientIp(req), 60))) return send(res, 429, { error: "That's a lot of screenshots this hour. Take a breather and try again soon." });
    if (!(await allowToday("shots", Math.ceil(Number(process.env.SCREENSHOTS_PER_DAY || 1500) / 6)))) return send(res, 429, { error: "Today's free reading is used up. Come back tomorrow!" });
    const known = (Array.isArray(body.known) ? body.known : []).map((t) => String(t).slice(0, 140)).slice(0, 400);
    const lists = (Array.isArray(body.lists) ? body.lists : []).map((t) => String(t).slice(0, 40)).slice(0, 120);
    return send(res, 200, { screenshots: await readScreenshots(shots, known, lists) });
  } catch (e) {
    return send(res, e.status ?? 500, { error: e.status ? e.message : "Couldn't read those. Try again." });
  }
}
