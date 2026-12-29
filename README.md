# Folio Reader

A small EPUB reader that runs in the browser and remembers where you stopped reading.

## What it does

- Opens an EPUB and shows it one page at a time
- Turns pages with the buttons or the left and right arrow keys
- Saves your place in the browser and reopens the book there

It comes with a short sample book, *The Lighthouse Keeper's Ledger*, so there is something to read right away.

## Run it

You need Node.js and the `zip` command (already on macOS and most Linux systems).

```bash
cd apps/web-reader
npm install
npm run dev
```

`npm run dev` packs the sample book into an EPUB first, then starts the reader. Open the address it prints.

## How it works

An EPUB is a zip file of HTML chapters plus a list of what order they go in. [epub.js](https://github.com/futurepress/epub.js) unpacks and draws the pages. Every time the page changes, the reader saves a CFI, which is the standard way to point at an exact spot in an EPUB. The main code is in [`apps/web-reader/src/main.ts`](apps/web-reader/src/main.ts).

## Not done yet

- Only opens the sample book, with no way to pick your own file
- Your place is saved in one browser only and doesn't sync between devices
- No automated tests

## License

MIT. See [LICENSE](LICENSE).
