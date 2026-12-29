import type { Book } from "epubjs";

/** One line in the table of contents. */
export interface Chapter {
  label: string;
  href: string;
  /** Position of the chapter's file in reading order. */
  index: number;
  children: Chapter[];
}

interface TocItem {
  label: string;
  href: string;
  subitems?: TocItem[];
}

/** Reads a book's table of contents, leaving out links that don't lead into the book. */
export async function loadChapters(book: Book): Promise<Chapter[]> {
  const navigation = await book.loaded.navigation;
  const { navPath, ncxPath } = book.packaging;

  const convert = (items: TocItem[]): Chapter[] =>
    items.flatMap((item) => {
      const children = convert(item.subitems ?? []);
      const href = resolveHref(navPath || ncxPath, item.href);
      const section = href ? book.spine.get(href) : null;
      // A heading that isn't a link itself may still have real chapters under it.
      if (!href || !section) return children;
      return [{ label: item.label.trim(), href, index: section.index ?? 0, children }];
    });

  return convert(navigation.toc);
}

/**
 * Links in a table of contents are relative to the contents file, but epub.js looks chapters
 * up relative to the package file. Those differ when the contents file has its own folder.
 */
export function resolveHref(tocPath: string, href: string): string | null {
  // URL does the "../" arithmetic. The host is a stand-in and is thrown away again.
  const base = new URL(tocPath, "http://book/");
  if (!href || !URL.canParse(href, base)) return null;
  const url = new URL(href, base);
  return url.origin === base.origin ? url.pathname.slice(1) + url.hash : null;
}

/** The chapter being read: the last one that starts at or before this file. */
export function chapterAt(chapters: Chapter[], index: number): Chapter | undefined {
  const all = chapters.flatMap(function flatten(chapter): Chapter[] {
    return [chapter, ...chapter.children.flatMap(flatten)];
  });
  const started = all.filter((chapter) => chapter.index <= index);
  const latest = Math.max(...started.map((chapter) => chapter.index));
  return started.find((chapter) => chapter.index === latest);
}
