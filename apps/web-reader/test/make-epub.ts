import JSZip from "jszip";

/** Builds a small valid EPUB for tests. `changes` adds, replaces or (with null) removes files. */
export async function makeEpub(changes: Record<string, string | null> = {}): Promise<Uint8Array> {
  const page = (title: string, body: string) =>
    `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${title}</title></head><body>${body}</body></html>`;

  const files: Record<string, string | null> = {
    mimetype: "application/epub+zip",
    "META-INF/container.xml": `<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
      <rootfiles><rootfile full-path="book/package.opf" media-type="application/oebps-package+xml"/></rootfiles>
    </container>`,
    // The contents file has a folder of its own, which many real books do.
    "book/package.opf": `<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
      <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:identifier id="id">test-book</dc:identifier><dc:title>Test Book</dc:title><dc:language>en</dc:language>
      </metadata>
      <manifest>
        <item id="nav" href="parts/nav/toc.xhtml" media-type="application/xhtml+xml" properties="nav"/>
        <item id="one" href="parts/text/one.xhtml" media-type="application/xhtml+xml"/>
        <item id="two" href="parts/text/two.xhtml" media-type="application/xhtml+xml"/>
      </manifest>
      <spine><itemref idref="one"/><itemref idref="two"/></spine>
    </package>`,
    "book/parts/nav/toc.xhtml": `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
      <head><title>Contents</title></head><body><nav epub:type="toc"><ol>
        <li><a href="../text/one.xhtml">First chapter</a></li>
        <li><a href="../text/two.xhtml">Second chapter</a>
          <ol><li><a href="../text/two.xhtml#later">A later part</a></li></ol></li>
        <li><a href="https://example.com/">Somewhere else</a></li>
      </ol></nav></body></html>`,
    "book/parts/text/one.xhtml": page("One", `<h1>First chapter</h1>${"<p>Some words to read.</p>".repeat(80)}`),
    "book/parts/text/two.xhtml": page("Two", `<h1>Second chapter</h1><p id="later">The end.</p>`),
    ...changes,
  };

  const zip = new JSZip();
  for (const [name, text] of Object.entries(files)) {
    if (text !== null) zip.file(name, text);
  }
  return zip.generateAsync({ type: "uint8array" });
}

/** The same book as makeEpub, in the form the reader's own code takes. */
export async function makeEpubBuffer(changes?: Record<string, string | null>): Promise<ArrayBuffer> {
  return (await makeEpub(changes)).slice().buffer;
}
