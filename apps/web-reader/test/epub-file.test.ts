import { describe, expect, test } from "vitest";
import { bookId, checkEpub } from "../src/epub-file";
import { makeEpubBuffer } from "./make-epub";

const encryption = (algorithm: string) =>
  `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#">
    <enc:EncryptedData><enc:EncryptionMethod Algorithm="${algorithm}"/></enc:EncryptedData>
  </encryption>`;

describe("checkEpub", () => {
  test("accepts a normal book", async () => {
    await expect(checkEpub(await makeEpubBuffer())).resolves.toBeUndefined();
  });

  test("rejects a file that isn't a zip", async () => {
    const text = new TextEncoder().encode("just some text").buffer as ArrayBuffer;
    await expect(checkEpub(text)).rejects.toThrow("isn't an EPUB");
  });

  test("rejects a zip that isn't a book", async () => {
    const bytes = await makeEpubBuffer({ "META-INF/container.xml": null });
    await expect(checkEpub(bytes)).rejects.toThrow("isn't an EPUB");
  });

  test.each([
    ["missing", null],
    ["not XML", "<package"],
    ["without chapters", "<package><metadata/><manifest/><spine/></package>"],
  ])("rejects a book whose package file is %s", async (_, packageFile) => {
    const bytes = await makeEpubBuffer({ "book/package.opf": packageFile });
    await expect(checkEpub(bytes)).rejects.toThrow("damaged");
  });

  test("explains when a book is copy-protected", async () => {
    const xml = encryption("http://www.w3.org/2001/04/xmlenc#aes128-cbc");
    const bytes = await makeEpubBuffer({ "META-INF/encryption.xml": xml });
    await expect(checkEpub(bytes)).rejects.toThrow("copy-protected");
  });

  test("accepts a book that only scrambles its fonts", async () => {
    const xml = encryption("http://www.idpf.org/2008/embedding");
    const bytes = await makeEpubBuffer({ "META-INF/encryption.xml": xml });
    await expect(checkEpub(bytes)).resolves.toBeUndefined();
  });
});

describe("bookId", () => {
  const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;

  test("is the same for the same contents and different for others", async () => {
    expect(await bookId(bytes("a"))).toBe(await bookId(bytes("a")));
    expect(await bookId(bytes("a"))).not.toBe(await bookId(bytes("b")));
  });

  test("is a SHA-256 in hexadecimal", async () => {
    expect(await bookId(bytes("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});
