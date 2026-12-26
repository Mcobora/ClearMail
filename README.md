# ClearMail

**ClearMail** is a calm, local-first email management app built with zero runtime dependencies. It discovers emails you are subscribed to, makes unsubscribing effortless, automatically categorizes messages with customizable rules, and generates concise summaries with extracted action items.

## Features

- **Subscription Discovery & Unsubscribe Manager**
  - Detects subscriptions from RFC 2369 `List-Unsubscribe`, RFC 8058 `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, `List-ID`, `Precedence: bulk/list`, and body unsubscribe links.
  - Shows sending cadence (`~emails/week`), read rate, last received date, and exact unsubscribe method (`One-Click`, `Link`, or `Mailto`).
  - Supports **one-click unsubscribe** (live HTTPS POST via the included Node server with SSRF protections, or safe local tracking in static mode), bulk selection & unsubscribe, muting, keeping, and instant **Undo**.
  - Exports **Gmail Filter XML** (`Settings → Filters and Blocked Addresses → Import filters`) and JSON unsubscribe logs.

- **Auto-Categorization & Rules**
  - Automatically groups messages into *Work & Priority*, *Newsletters*, *Receipts & Billing*, *Promotions*, *Social & Community*, *Notifications*, and *Personal*.
  - Create custom categories, add/toggle sender, domain, subject, or body rules, test sample emails live, and re-run rules across your entire inbox.

- **Email Summaries & Daily Digest**
  - Built-in client-side extractive summarizer produces a one-line TL;DR, bullet takeaways (`Short`, `Balanced`, or `Detailed`), intent tags, estimated reading time saved, and checkable **action items / deadlines**.
  - Category-level digest rollups on the home view.
  - Optional BYO OpenAI-compatible API endpoint support (stored locally in your browser) for on-demand AI summary refreshes.

- **Import Real Emails Privately**
  - Drag and drop `.eml`, `.mbox` (e.g., Google Takeout → Mail), or `.json` files — parsed entirely in your browser.
  - Includes 24 curated sample emails with realistic RFC headers using safe RFC 2606 `.example` domains so every feature works immediately out of the box.

- **Calm Reading Experience**
  - Warm paper-and-ink editorial light theme and refined dark mode.
  - Responsive layout with keyboard shortcuts: `/` search, `j`/`k` navigate emails, `e` archive, `u` unsubscribe modal, `Esc` close.

## Quick Start

Requires **Node.js 18+** (no `npm install` needed — zero external dependencies).

```bash
npm start
# Open http://127.0.0.1:4173
```

Or open `index.html` via any static file server (GitHub Pages works out of the box).

## Tests

```bash
npm test
```

## Android APK & Google Play Store

ClearMail includes a zero-dependency Android wrapper (`android/`) targeting **API 35** with adaptive minimalistic launcher icons, offline ES module asset serving, file picker support for `.eml`/`.mbox`/`.json` imports, and external link handling.

Build and sign the APK directly using Android SDK build-tools:

```bash
./android/build-apk.sh
# Output: dist/ClearMail-v1.0.0.apk
```

For Google Play Store submission assets (`playstore-icon-512.png`, `feature-graphic-1024x500.png`, privacy policy draft, store copy, and `.aab` upload steps), see [`store-listing/PLAY_STORE_GUIDE.md`](store-listing/PLAY_STORE_GUIDE.md).

## Project Structure

```text
clearmail/
├── index.html                  # Semantic HTML shell
├── manifest.json               # PWA web manifest
├── server.mjs                  # Zero-dependency Node server + safe RFC 8058 proxy
├── assets/                     # Web / PWA icons (180, 192, 512 PNG)
├── android/                    # Zero-dependency Android app + build-apk.sh + Gradle files
├── store-listing/              # Play Store 512px icon, feature graphic, privacy policy & guide
├── styles/
│   ├── tokens.css              # Light & dark design tokens
│   ├── main.css                # Layout shell & shared UI components
│   └── views.css               # Digest, Inbox, Subscriptions, Rules & Settings views
├── src/
│   ├── data/defaults.js        # Default categories, rules & sample inbox
│   ├── services/
│   │   ├── subscription.js     # RFC 2369 / 8058 parser & sender aggregator
│   │   ├── categorizer.js      # Rules engine, heuristics & Gmail Filter XML export
│   │   ├── summarizer.js       # Extractive summarizer + optional BYO LLM caller
│   │   ├── importer.js         # Client-side .eml, .mbox & .json parser
│   │   ├── storage.js          # localStorage persistence & download helper
│   │   └── escape.js           # HTML escaping & URL sanitization
│   └── ui/
│       ├── icons.js            # Inline SVG icon helpers
│       ├── views.js            # Pure HTML view renderers
│       └── app.js              # State controller, router & event handlers
└── tests/
    └── services.test.mjs       # Node built-in test runner suite
```

## License

MIT
