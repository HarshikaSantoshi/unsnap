# Unsnap

**Undo the screenshot, keep what it was for.**

You took the screenshot so you'd remember. Then never looked again.

Drop in the screenshots you saved to remember things. Every book recommended in an Instagram comment thread, every course in a carousel, every show, tool and place becomes its own note, sorted and with no repeats, ready for Apple Notes, a doc, or plain text. Then you get the list of screenshots that are safe to delete.

Think of it as [Tab Bankruptcy](https://github.com/HarshikaSantoshi/tab-bankruptcy) for your camera roll.

**Try it:** <your-vercel-url>

DELETE THIS LINE AND ADD A SCREENSHOT

## Why

<!-- Write this in your own words. Starter: -->
My camera roll has hundreds of screenshots of books to read, places to try, job posts and recipes. I took each one so I'd remember it, and then it disappeared into thousands of photos. I wanted them as notes I'd actually use, and my storage back.

## How it works

- **Pick screenshots** from Photos (on iPhone: the Screenshots album → Select), or drop them in on a computer. Or try the built-in samples.
- **Shrunk on your device** to 1600px JPEGs, then read three at a time (two batches at once) by **Gemini**, which works out why each one was saved and pulls out **every item in it**: a comment thread with eight book recommendations becomes eight book notes, a carousel of five courses becomes five. Each note keeps the details that matter: authors, providers, prices, addresses, links.
- **No repeats:** the same book mentioned twice, screenshotted twice, or saved last week is added once. The AI is told what you already have, and a title matcher double-checks ("Atomic Habits" = "atomic habits by James Clear", but "Dune" ≠ "Dune Messiah"). What you've saved is remembered in your browser for next time.
- **Sorted into growing lists:** books, Wattpad stories, courses, shows, recipes and places each have a fixed list (📚 Books, 📖 Wattpad, 🎓 Courses…). Everything else goes into a **topic list the AI names the way you'd label a folder**: job sites into 💼 Job search, coding interview patterns into 🧠 DSA patterns, AI apps into 🤖 AI tools. It's shown your existing lists and reuses them, so lists grow instead of multiplying, and "AI Tools" and "🤖 AI tools" are treated as the same list.
- **Private screenshots are kept:** cards, IDs, bookings and private messages stay in your Photos (never on the delete list), and their details are never copied into your notes, since notes sync to iCloud and show up in search. Used one-time codes are the exception: they're useless, so they're safe to delete.
- **Your notes, your way:** one button per category adds that list to its Apple Note (the share sheet on iPhone, iPad and Mac can add to an existing note); or put everything in one note, copy as text, download a **doc** (opens in Word, Pages and Google Docs), or **Markdown**.
- **Safe to delete:** thumbnails of every screenshot that's fully captured, in Screenshots-album order, so you can select them in Photos in one pass.

## iPhone Shortcut

One tap on your home screen: the [Shortcut](public/shortcut.html) (at `/shortcut.html` on the live site) reads the next 300 screenshots straight from Photos, oldest first, and saves a bookmark so the next tap continues (a 9,000-screenshot backlog is about 30 taps; after that it just picks up new ones). It reads their text **on the phone** with iOS's own text recognition (so the screenshots never leave it), adds each new item to the right note in an **Unsnap** folder (creating 📚 Books, 🧠 DSA patterns, 💼 Job search… the first time each is needed), and deletes the captured screenshots after iOS asks you to confirm (they sit in Recently Deleted for 30 days).

It calls `POST /api/shortcut` with the screenshot's text and your notes' current text (plus an optional `key`: set `OWNER_KEY` on your own deployment for 5,000 a day instead of the public limits):

```json
{ "text": "maya.reads The Overstory by Richard Powers…", "note": "📚 Books\n• Atomic Habits: James Clear\n…" }
```

and gets back only what's new, grouped by note:

```json
{
  "notes": [{ "name": "📚 Books", "lines": "• The Overstory: Richard Powers." }],
  "summary": "Added 1 to 📚 Books",
  "repeats": 1,
  "deleteText": "yes"
}
```

For screenshots that are mostly pictures, it can send `{ "image": "<base64>", "mimeType": "image/jpeg" }` instead.

## Privacy

Screenshots and notes are never stored. Pictures are read once by Gemini and the notes live in your browser tab until you save them. See [privacy](public/privacy.html).

## Run it yourself

```bash
cp .env.example .env.local   # add GEMINI_API_KEY
npm run dev                   # http://localhost:3000
```

No key? `SHOTS_MOCK_AI=1 npm run dev` uses a stand-in for Gemini.

## What I'd change

- An Android version of the Shortcut (Tasker or a small app).
- Send notes straight into Notion or Google Keep.
- Find duplicates and near-duplicates across years of screenshots, not just one batch.

## License

MIT
