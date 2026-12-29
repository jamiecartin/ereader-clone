// Packs samples/books/lighthouse-keepers-ledger into public/book.epub.
// An EPUB is a zip file with one special rule: a file called "mimetype" has to come
// first and be stored without compression, so other programs can recognise the format.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";

const app = dirname(dirname(fileURLToPath(import.meta.url)));
const source = join(app, "../../samples/books/lighthouse-keepers-ledger");
const target = join(app, "public/book.epub");

// The reader recognises a book by a fingerprint of its bytes. A fixed date and a sorted
// file list give the same bytes on every build, so a saved place survives a new release.
const date = new Date("2026-01-01T00:00:00Z");

const zip = new JSZip();
const mimetype = (await readFile(join(source, "mimetype"), "utf8")).trim();
zip.file("mimetype", mimetype, { compression: "STORE", date });

const entries = await readdir(source, { recursive: true, withFileTypes: true });
const files = entries
  .filter((entry) => entry.isFile() && !entry.name.startsWith("."))
  .map((entry) => join(entry.parentPath, entry.name))
  .filter((path) => path !== join(source, "mimetype"))
  .sort();

for (const path of files) {
  const name = relative(source, path).split(sep).join("/");
  zip.file(name, await readFile(path), { compression: "DEFLATE", date, createFolders: false });
}

await mkdir(dirname(target), { recursive: true });
await writeFile(target, await zip.generateAsync({ type: "nodebuffer", platform: "UNIX" }));
console.log(`Packed ${files.length + 1} files into public/book.epub`);
