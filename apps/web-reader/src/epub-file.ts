import JSZip from "jszip";

/** A problem worth telling the reader about. The message is shown on the page as it is. */
export class BookError extends Error {}

const NOT_AN_EPUB = "That file isn't an EPUB book, or it's damaged.";
const DAMAGED = "This book is damaged: its list of chapters is missing or can't be read.";
const PROTECTED = "This book is copy-protected (DRM), so Folio Reader can't open it.";

// Some publishers scramble only the fonts in a book. That isn't DRM and the text still opens.
const FONT_SCRAMBLING = [
  "http://www.idpf.org/2008/embedding",
  "http://ns.adobe.com/pdf/enc#RC",
];

/**
 * Checks a file before epub.js sees it, and throws a BookError if it can't be read.
 * epub.js can wait forever on a broken book, so problems are caught here instead.
 */
export async function checkEpub(bytes: ArrayBuffer): Promise<void> {
  const zip = await JSZip.loadAsync(bytes).catch(() => {
    throw new BookError(NOT_AN_EPUB);
  });

  // container.xml is the front door of every EPUB: it says where the package file is.
  const container = await readXml(zip, "META-INF/container.xml");
  if (!container) throw new BookError(NOT_AN_EPUB);

  if (await isProtected(zip)) throw new BookError(PROTECTED);

  // The package file lists every file in the book and the order to read them in.
  const packagePath = firstTag(container, "rootfile")?.getAttribute("full-path");
  const packageFile = packagePath ? await readXml(zip, packagePath) : null;
  const complete =
    packageFile &&
    firstTag(packageFile, "metadata") &&
    firstTag(packageFile, "manifest") &&
    firstTag(packageFile, "itemref");
  if (!complete) throw new BookError(DAMAGED);
}

/**
 * A fingerprint of the file's contents (SHA-256). Two different books never share a saved
 * place, even with the same file name, and renaming a book doesn't lose its place.
 */
export async function bookId(bytes: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function isProtected(zip: JSZip): Promise<boolean> {
  if (!zip.file("META-INF/encryption.xml")) return false;
  const encryption = await readXml(zip, "META-INF/encryption.xml");
  if (!encryption) return true;
  const methods = Array.from(encryption.getElementsByTagNameNS("*", "EncryptionMethod"));
  return methods.some(
    (method) => !FONT_SCRAMBLING.includes(method.getAttribute("Algorithm") ?? ""),
  );
}

async function readXml(zip: JSZip, path: string): Promise<Document | null> {
  const text = await zip.file(path)?.async("text").catch(() => null);
  if (!text) return null;
  const xml = new DOMParser().parseFromString(text, "application/xml");
  return xml.getElementsByTagName("parsererror").length > 0 ? null : xml;
}

function firstTag(xml: Document, name: string): Element | null {
  return xml.getElementsByTagNameNS("*", name)[0] ?? null;
}
