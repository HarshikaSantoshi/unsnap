/**
 * Sample screenshots, drawn on the fly so the demo needs no files: the kinds of
 * things people screenshot to remember. All names and numbers are made up.
 */
const W = 390;
const H = 844;

function phone(draw) {
  const c = document.createElement("canvas");
  c.width = W * 2;
  c.height = H * 2;
  const g = c.getContext("2d");
  g.scale(2, 2);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#111";
  g.font = "600 15px -apple-system, Inter, system-ui, sans-serif";
  g.fillText("9:41", 28, 34);
  g.fillText("▮▮▮  ◔", W - 92, 34);
  draw(g);
  return c;
}

function wrap(g, text, x, y, maxW, lh) {
  let line = "";
  for (const word of text.split(" ")) {
    const t = line ? `${line} ${word}` : word;
    if (g.measureText(t).width > maxW && line) {
      g.fillText(line, x, y);
      line = word;
      y += lh;
    } else line = t;
  }
  g.fillText(line, x, y);
  return y + lh;
}

const font = (w, s) => `${w} ${s}px -apple-system, Inter, system-ui, sans-serif`;

const SHOTS = [
  // 0: Instagram comments where people recommend books
  (g) => {
    g.fillStyle = "#111";
    g.font = font(700, 17);
    g.fillText("Comments", 150, 80);
    g.fillStyle = "#555";
    g.font = font(400, 14);
    wrap(g, "readwithnina · What's one book that changed how you think? 👇", 24, 116, 340, 20);
    const comments = [
      ["maya.reads", "The Overstory by Richard Powers, no contest 🌲", "2h · 412 likes"],
      ["dev_arjun", "Atomic Habits!! James Clear changed my mornings", "2h · 238 likes"],
      ["soph.ia", "Tomorrow, and Tomorrow, and Tomorrow 😭 Gabrielle Zevin", "1h · 190 likes"],
      ["k.tanaka", "Four Thousand Weeks by Oliver Burkeman. read it twice", "1h · 87 likes"],
      ["jules.writes", "seconding atomic habits", "58m · 40 likes"],
      ["rohanbuilds", "Project Hail Mary (Andy Weir), best audiobook ever", "40m · 66 likes"],
    ];
    let y = 180;
    comments.forEach(([u, t, meta], i) => {
      g.fillStyle = ["#f6c6a8", "#b9d7f5", "#d9c6f5", "#c6f0d2", "#f5e3a8", "#f5b9c6"][i];
      g.beginPath();
      g.arc(40, y - 6, 15, 0, 7);
      g.fill();
      g.fillStyle = "#111";
      g.font = font(700, 14);
      g.fillText(u, 66, y - 8);
      g.font = font(400, 15);
      const after = wrap(g, t, 66, y + 13, 290, 20);
      g.fillStyle = "#888";
      g.font = font(400, 12);
      g.fillText(`${meta} · Reply`, 66, after);
      y = after + 34;
    });
  },
  // 1: a carousel slide listing free courses
  (g) => {
    g.fillStyle = "#0f2a4a";
    g.fillRect(0, 50, W, 560);
    g.fillStyle = "#fff";
    g.font = font(800, 28);
    wrap(g, "4 free courses that are better than a degree", 28, 120, 330, 34);
    g.font = font(500, 17);
    [
      ["1", "CS50: Intro to Computer Science", "Harvard · edX"],
      ["2", "Machine Learning Specialization", "Andrew Ng · Coursera"],
      ["3", "Learning How to Learn", "Coursera"],
      ["4", "The Missing Semester of Your CS Education", "MIT"],
    ].forEach(([n, t, by], i) => {
      const y = 250 + i * 86;
      g.fillStyle = "#ffd166";
      g.font = font(800, 22);
      g.fillText(n, 28, y);
      g.fillStyle = "#fff";
      g.font = font(600, 17);
      wrap(g, t, 60, y - 2, 300, 22);
      g.fillStyle = "#a9c3e6";
      g.font = font(400, 14);
      g.fillText(by, 60, y + 40);
    });
    g.fillStyle = "#111";
    g.font = font(700, 15);
    g.fillText("learnwithlena  Save this for later 📌", 24, 650);
  },
  // 2: a post recommending a book (already in the comments)
  (g) => {
    g.fillStyle = "#111";
    g.font = font(700, 16);
    g.fillText("Maya Chen", 74, 96);
    g.fillStyle = "#777";
    g.font = font(400, 14);
    g.fillText("@mayabuilds · 2h", 74, 116);
    g.fillStyle = "#d9c6f5";
    g.beginPath();
    g.arc(46, 104, 20, 0, 7);
    g.fill();
    g.fillStyle = "#111";
    g.font = font(400, 18);
    const y = wrap(g, "If you read one book this winter, make it “The Overstory” by Richard Powers. I finished it and went for a walk in the woods. 🌲", 28, 162, 334, 27);
    g.fillStyle = "#2c6e3f";
    g.fillRect(28, y + 6, 334, 240);
    g.fillStyle = "#fff";
    g.font = "italic 400 30px Georgia, serif";
    g.fillText("The Overstory", 60, y + 120);
    g.font = font(500, 16);
    g.fillText("Richard Powers", 60, y + 152);
  },
  // 3: a carousel of AI tools
  (g) => {
    g.fillStyle = "#fff4e6";
    g.fillRect(0, 50, W, 600);
    g.fillStyle = "#111";
    g.font = font(800, 27);
    wrap(g, "3 AI tools I use every single day", 28, 120, 330, 34);
    [["🥣", "Granola", "takes my meeting notes for me"], ["🔎", "Perplexity", "search, but it cites its sources"], ["✏️", "Excalidraw", "quick diagrams that look hand-drawn"]].forEach(([e, n, d], i) => {
      const y = 230 + i * 120;
      g.fillStyle = "#fff";
      g.beginPath();
      g.roundRect(24, y - 40, 342, 96, 18);
      g.fill();
      g.font = "34px serif";
      g.fillText(e, 40, y + 18);
      g.fillStyle = "#111";
      g.font = font(700, 19);
      g.fillText(n, 96, y);
      g.fillStyle = "#666";
      g.font = font(400, 15);
      g.fillText(d, 96, y + 26);
    });
  },
  // 4: a recipe
  (g) => {
    g.fillStyle = "#fbe2c8";
    g.fillRect(0, 60, W, 250);
    g.font = "80px serif";
    g.fillText("🍜", 150, 210);
    g.fillStyle = "#111";
    g.font = font(800, 26);
    wrap(g, "15-minute chili garlic noodles", 24, 350, 340, 32);
    g.font = font(700, 16);
    g.fillText("Ingredients", 24, 430);
    g.font = font(400, 16);
    ["200g wheat noodles", "4 cloves garlic, minced", "2 tbsp chili crisp", "1 tbsp soy sauce", "1 tsp sugar", "2 scallions"].forEach((t, i) => g.fillText(`•  ${t}`, 24, 460 + i * 28));
  },
  // 5: a place on a map
  (g) => {
    g.fillStyle = "#e8efe4";
    g.fillRect(0, 50, W, 420);
    g.strokeStyle = "#fff";
    g.lineWidth = 10;
    for (const [a, b, c, d] of [[0, 160, W, 220], [120, 50, 170, 470], [0, 360, W, 330], [280, 50, 250, 470]]) {
      g.beginPath();
      g.moveTo(a, b);
      g.lineTo(c, d);
      g.stroke();
    }
    g.fillStyle = "#e5483b";
    g.beginPath();
    g.arc(200, 250, 16, 0, 7);
    g.fill();
    g.fillStyle = "#111";
    g.font = font(800, 24);
    g.fillText("Lumen Coffee Bar", 24, 520);
    g.font = font(400, 16);
    g.fillStyle = "#555";
    g.fillText("Café · $$ · ★ 4.7 (1,204)", 24, 550);
    g.fillText("1820 Valencia St, San Francisco", 24, 578);
    g.fillStyle = "#111";
    wrap(g, "“Get the cardamom latte and the window seat. Quiet on weekday mornings.”", 24, 630, 340, 24);
  },
  // 6: a two-factor code (private)
  (g) => {
    g.fillStyle = "#f2f2f7";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#111";
    g.font = font(600, 15);
    g.fillText("9:41", 28, 34);
    g.fillStyle = "#fff";
    g.beginPath();
    g.roundRect(16, 90, W - 32, 130, 18);
    g.fill();
    g.fillStyle = "#111";
    g.font = font(700, 15);
    g.fillText("Messages · now", 34, 122);
    g.font = font(400, 16);
    wrap(g, "Your Harbor Bank verification code is 482913. Don't share it with anyone.", 34, 150, 320, 24);
  },
  // 7: a notes-app list of things to watch
  (g) => {
    g.fillStyle = "#fffbea";
    g.fillRect(0, 50, W, H);
    g.fillStyle = "#111";
    g.font = font(800, 26);
    g.fillText("to watch 🍿", 24, 110);
    g.font = font(400, 18);
    ["The Social Network", "Severance (apple tv)", "that documentary about the octopus??"].forEach((t, i) => g.fillText(`•  ${t}`, 24, 160 + i * 36));
  },
  // 8: an accidental lock-screen screenshot (kept 8th: the stand-in AI relies on the order)
  (g) => {
    g.fillStyle = "#0b0b0f";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#fff";
    g.font = font(200, 84);
    g.fillText("9:41", 108, 230);
    g.font = font(500, 20);
    g.fillText("Tuesday, December 8", 104, 140);
  },
  // 9: a Wattpad reading list
  (g) => {
    g.fillStyle = "#ff6122";
    g.fillRect(0, 50, W, 70);
    g.fillStyle = "#fff";
    g.font = font(800, 24);
    g.fillText("Reading List: comfort reads", 24, 96);
    [["The Bad Boy's Girl", "blairholden", "Completed · 42 parts · 98.1M reads"], ["Cupid's Match", "LaurenPalphreyman", "Completed · 35 parts · 37.4M reads"]].forEach(([t, a, m], i) => {
      const y = 170 + i * 150;
      g.fillStyle = ["#e9b0c0", "#a8c7e9"][i];
      g.fillRect(24, y, 80, 120);
      g.fillStyle = "#111";
      g.font = font(700, 18);
      g.fillText(t, 120, y + 28);
      g.fillStyle = "#555";
      g.font = font(400, 15);
      g.fillText(`by ${a}`, 120, y + 54);
      g.fillText(m, 120, y + 80);
    });
  },
  // 10: interview tips
  (g) => {
    g.fillStyle = "#eef6ff";
    g.fillRect(0, 50, W, 560);
    g.fillStyle = "#111";
    g.font = font(800, 26);
    wrap(g, "2 interview tips nobody tells you", 24, 120, 340, 32);
    g.font = font(600, 17);
    wrap(g, "1. Send a thank-you note within 24 hours, and mention one specific thing you talked about.", 24, 220, 340, 25);
    wrap(g, "2. Always ask: what's the team's biggest challenge right now?", 24, 340, 340, 25);
  },
  // 11: DSA patterns cheat sheet
  (g) => {
    g.fillStyle = "#101418";
    g.fillRect(0, 50, W, H);
    g.fillStyle = "#7ee787";
    g.font = font(800, 24);
    g.fillText("DSA patterns cheat sheet", 24, 110);
    g.font = font(600, 16);
    [["Sliding window", "longest / shortest subarray with a condition"], ["Two pointers", "sorted array, pair sums, dedupe in place"], ["Fast & slow pointers", "cycle in linked list, find middle"], ["Top K elements", "heap of size K"]].forEach(([t, d], i) => {
      const y = 170 + i * 90;
      g.fillStyle = "#fff";
      g.font = font(700, 18);
      g.fillText(`${i + 1}. ${t}`, 24, y);
      g.fillStyle = "#9aa4ae";
      g.font = font(400, 15);
      g.fillText(d, 44, y + 28);
    });
  },
  // 12: job sites
  (g) => {
    g.fillStyle = "#111";
    g.font = font(800, 24);
    wrap(g, "Job sites that actually work for remote roles", 24, 110, 340, 30);
    g.font = font(400, 17);
    [["Wellfound", "startup jobs, equity listed upfront"], ["Himalayas", "remote only, salaries shown"]].forEach(([t, d], i) => {
      g.font = font(700, 18);
      g.fillText(t, 24, 220 + i * 70);
      g.font = font(400, 15);
      g.fillStyle = "#555";
      g.fillText(d, 24, 246 + i * 70);
      g.fillStyle = "#111";
    });
  },
];

/** The samples as files, newest first, like a camera roll. */
export async function sampleFiles() {
  const now = Date.now();
  return Promise.all(
    SHOTS.map(
      (draw, i) =>
        new Promise((resolve) =>
          phone(draw).toBlob((b) => resolve(new File([b], `IMG_${4100 - i}.PNG`, { type: "image/png", lastModified: now - i * 86_400_000 })), "image/png"),
        ),
    ),
  );
}
