/**
 * A stand-in for Gemini for local testing (SHOTS_MOCK_AI=1). It recognizes the
 * sample screenshots by their order and returns what a good answer looks like,
 * including repeats (to test that they're dropped).
 */
const BY_SAMPLE = [
  // 0: Instagram comments recommending books (one repeat inside)
  { items: [
    { kind: "book", title: "The Overstory", note: "Richard Powers. Recommended in the comments." },
    { kind: "book", title: "Atomic Habits", note: "James Clear." },
    { kind: "book", title: "Tomorrow, and Tomorrow, and Tomorrow", note: "Gabrielle Zevin." },
    { kind: "book", title: "Four Thousand Weeks", note: "Oliver Burkeman." },
    { kind: "book", title: "atomic habits by James Clear", note: "Mentioned again." },
    { kind: "book", title: "Project Hail Mary", note: "Andy Weir." },
  ] },
  // 1: a carousel listing courses
  { items: [
    { kind: "course", title: "CS50's Introduction to Computer Science", note: "Harvard, free on edX." },
    { kind: "course", title: "Machine Learning Specialization", note: "Andrew Ng, Coursera." },
    { kind: "course", title: "Learning How to Learn", note: "Coursera, free." },
    { kind: "course", title: "The Missing Semester of Your CS Education", note: "MIT, free online." },
  ] },
  // 2: a post recommending a book (already seen in sample 0)
  { items: [{ kind: "book", title: "The Overstory", note: "Richard Powers." }] },
  // 3: AI tools carousel
  { items: [
    { kind: "tool", list: "🤖 AI tools", title: "Granola", note: "AI meeting notes." },
    { kind: "tool", list: "🤖 AI tools", title: "Perplexity", note: "AI search with sources." },
    { kind: "tool", list: "AI Tools", title: "Excalidraw", note: "Hand-drawn style diagrams." },
  ] },
  // 4: recipe
  { items: [{ kind: "recipe", title: "15-minute chili garlic noodles", note: "Noodles, garlic, chili crisp, soy sauce, sugar, scallions." }] },
  // 5: a place
  { items: [{ kind: "place", title: "Lumen Coffee Bar", note: "1820 Valencia St, San Francisco. Cardamom latte, quiet weekday mornings." }] },
  // 6: 2FA code (throwaway)
  { items: [], sensitive: true, throwaway: true },
  // 7: movies list
  { items: [
    { kind: "watch", title: "The Social Network", note: "Movie, 2010." },
    { kind: "watch", title: "Severance", note: "TV series, Apple TV+." },
  ] },
  // 8: lock screen
  { items: [], nothing: true },
  // 9: interview tips
  { items: [
    { kind: "tip", list: "🎤 Interview tips", title: "Send a thank-you note within 24 hours", note: "Mention one specific thing from the conversation." },
    { kind: "tip", list: "🎤 Interview tips", title: "Ask about the team's biggest challenge", note: "Good last question in any interview." },
  ] },
  // 10: DSA patterns
  { items: [
    { kind: "tip", list: "🧠 DSA patterns", title: "Sliding window", note: "Contiguous subarrays or substrings with a condition (longest, shortest, max sum)." },
    { kind: "tip", list: "🧠 DSA patterns", title: "Two pointers", note: "Sorted arrays, pairs that sum to a target, removing duplicates in place." },
    { kind: "tip", list: "🧠 DSA patterns", title: "Fast and slow pointers", note: "Cycle detection in linked lists, finding the middle." },
    { kind: "tip", list: "🧠 DSA patterns", title: "Top K elements", note: "Use a heap of size K." },
  ] },
  // 11: job sites
  { items: [
    { kind: "tool", list: "💼 Job search", title: "Wellfound", note: "Startup jobs with upfront equity." },
    { kind: "tool", list: "💼 Job search", title: "Himalayas", note: "Remote jobs, salary transparency." },
  ] },
];

export async function mockGemini(system, parts) {
  // MOCK_DELAY_MS slows answers down, to test the time limit.
  if (process.env.MOCK_DELAY_MS) await new Promise((r) => setTimeout(r, Number(process.env.MOCK_DELAY_MS)));
  const text = parts.map((p) => p.text ?? "").join("\n");
  const ids = parts.filter((p) => p.text?.startsWith("Screenshot id:")).map((p) => p.text.slice(15).split(/[\s(]/)[0].trim());
  return {
    screenshots: ids.map((id) => {
      // the web app's ids are s1, s2…; sample n is id s(n+1). The Shortcut sends plain
      // numbers with each screenshot's own text: use that text to pick one.
      let n = Number(String(id).replace(/\D/g, "")) - 1;
      if (/^\d+$/.test(id)) {
        const own = parts.find((p) => p.text?.startsWith(`Screenshot id: ${id} `))?.text ?? "";
        if (/happy birthday|facetime/i.test(own)) return { id, items: [], nothing: true, delete: false };
        if (/places|cappadocia/i.test(own)) return { id, items: [{ kind: "place", list: "📍 Places", title: "Sunset Point, Cappadocia", note: "20–30 min walk up; go for sunset." }], delete: true };
        if (/recipe|glitter/i.test(own)) return { id, items: [{ kind: "recipe", list: "🍳 Recipes", title: "Edible Glitter", note: "1/4 cup sugar and food colouring." }], delete: true };
      }
      if (/comments|overstory/i.test(text) && id === "1") n = 0;
      if (/courses/i.test(text) && id === "1") n = 1;
      if (/sliding window|dsa/i.test(text) && id === "1") n = 10;
      if (/inspo|ootd|nails/i.test(text) && id === "1") return { id, items: [{ kind: "other", list: "✨ Inspo", title: "Almond chrome nails", note: "Chrome finish, almond shape (kept in Photos)." }], sensitive: false, delete: false };
      if (/card number|passport/i.test(text) && id === "1") return { id, items: [], sensitive: true, throwaway: false, delete: false };
      if (/verification code/i.test(text) && id === "1") return { id, items: [], sensitive: true, throwaway: true, delete: true };
      const sample = BY_SAMPLE[((n % BY_SAMPLE.length) + BY_SAMPLE.length) % BY_SAMPLE.length];
      return { id, items: sample.items, sensitive: !!sample.sensitive, throwaway: !!sample.throwaway, nothing: !!sample.nothing, delete: true };
    }),
  };
}
