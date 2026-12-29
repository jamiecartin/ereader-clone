import ePub from "epubjs";
import { describe, expect, test } from "vitest";
import { chapterAt, loadChapters, resolveHref, type Chapter } from "../src/chapters";
import { makeEpubBuffer } from "./make-epub";

describe("resolveHref", () => {
  test.each([
    ["nav.xhtml", "chapter1.xhtml", "chapter1.xhtml"],
    ["nav/toc.xhtml", "../text/one.xhtml#part-2", "text/one.xhtml#part-2"],
    ["nav.xhtml", "chapter%201.xhtml", "chapter%201.xhtml"],
  ])("from %s, %s leads to %s", (tocPath, href, expected) => {
    expect(resolveHref(tocPath, href)).toBe(expected);
  });

  test.each(["", "https://example.com/", "javascript:alert(1)"])("ignores %j", (href) => {
    expect(resolveHref("nav.xhtml", href)).toBeNull();
  });
});

test("loadChapters reads a real book and leaves out links to other places", async () => {
  const book = ePub();
  await book.open(await makeEpubBuffer(), "binary");
  expect(await loadChapters(book)).toEqual([
    { label: "First chapter", href: "parts/text/one.xhtml", index: 0, children: [] },
    {
      label: "Second chapter",
      href: "parts/text/two.xhtml",
      index: 1,
      children: [{ label: "A later part", href: "parts/text/two.xhtml#later", index: 1, children: [] }],
    },
  ]);
});

describe("chapterAt", () => {
  const chapter = (label: string, index: number, children: Chapter[] = []): Chapter => ({
    label,
    href: `${label}.xhtml`,
    index,
    children,
  });
  const chapters = [chapter("one", 1, [chapter("one-b", 2)]), chapter("two", 5)];

  test.each([
    [0, undefined], // a cover page before the first chapter
    [1, "one"],
    [2, "one-b"],
    [4, "one-b"], // a chapter that continues in a second file
    [9, "two"],
  ])("file %i belongs to %s", (index, label) => {
    expect(chapterAt(chapters, index)?.label).toBe(label);
  });
});
