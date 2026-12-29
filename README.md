# Folio Reader

[![Web reader](https://github.com/jamiecartin/ereader-clone/actions/workflows/web-reader.yml/badge.svg)](https://github.com/jamiecartin/ereader-clone/actions/workflows/web-reader.yml)

A small EPUB reader that runs in the browser. Open a book, read it a page at a time, and pick up where you stopped. Books stay on your device.

**[Try the live demo](https://jamiecartin.github.io/ereader-clone/)**

![Folio Reader showing chapter 2 of its sample book, with buttons for contents, text size and theme](docs/screenshot.png)

## What it does

- Opens your own EPUB files, with a file picker or by dragging one onto the page
- Remembers your place in each book separately
- Shows the table of contents, the current chapter and how far through the book you are
- Changes text size and switches between light and dark themes, and remembers both
- Works with a keyboard and on a phone-sized screen
- Tells you what's wrong when a file is damaged, copy-protected or not an EPUB

It opens with a short sample book, *The Lighthouse Keeper's Ledger*, so there is something to read right away.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
cd apps/web-reader
npm install
npm run dev
```

Open the address it prints.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the reader for development |
| `npm test` | Runs the unit tests |
| `npm run build` | Checks the types and builds the site into `dist` |
| `npm run test:e2e` | Runs the browser tests against that build. The first time, run `npx playwright install chromium` |

GitHub Actions runs the tests and the build on every push, and publishes the demo from `main` when they pass.

## How it works

An EPUB is a zip file of HTML chapters plus a list of what order they go in. [epub.js](https://github.com/futurepress/epub.js) unpacks the chapters and splits them into pages. The rest is in [`apps/web-reader/src`](apps/web-reader/src):

| File | Job |
|---|---|
| `main.ts` | Connects the buttons, keys and dropped files to the open book |
| `reader.ts` | One open book. The only file that uses epub.js to draw pages |
| `epub-file.ts` | Checks a file before opening it, and works out its fingerprint |
| `chapters.ts` | Reads the table of contents and finds the current chapter |
| `storage.ts` | Saves places and settings in the browser |

Two choices worth knowing about:

**Saved places.** Your place is saved as a CFI, the EPUB standard's address for an exact spot in the text, so it still works after you change the text size. Each book is recognised by a SHA-256 fingerprint of its contents rather than its file name, so renaming a file doesn't lose your place.

**Books aren't trusted.** A chapter is a web page, and it could contain anything. Each one is drawn in a sandboxed frame where scripts can't run, and the page's content security policy stops a book from loading anything from the internet.

## Limits

- Reloading the page goes back to the sample book. Open your book again and it returns to your place.
- Places are saved in one browser and don't sync between devices. Syncing would need a small server, and is a possible next step.
- Copy-protected (DRM) books can't be opened.
- Links to websites inside a book don't open.
- Text that a book sets to a fixed size doesn't change with the text size buttons.

## License

MIT. See [LICENSE](LICENSE). The built site includes `licenses.md`, which lists the libraries it uses and their licenses.
