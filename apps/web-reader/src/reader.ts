import ePub, { EpubCFI, type Book, type Location, type Rendition } from "epubjs";
import { loadChapters, type Chapter } from "./chapters";
import { BookError } from "./epub-file";
import type { Settings } from "./storage";

const PAGE_COLOURS = {
  light: { paper: "#fffdf8", ink: "#222222", link: "#1a5a8a" },
  dark: { paper: "#1b1d20", ink: "#e4dfd5", link: "#8fbce6" },
};

const TOO_SLOW = "This book is taking too long to open. It may be damaged.";
const CANT_SHOW = "This book can't be shown. It may be damaged.";

export interface Place {
  cfi: string;
  /** Position of the current file in reading order, used to find the chapter name. */
  index: number;
  /** How far through the book, 0 to 100, or null while it's still being worked out. */
  percent: number | null;
}

interface Options {
  container: HTMLElement;
  settings: Settings;
  startAt?: string;
  onMove: (place: Place) => void;
  onKey: (event: KeyboardEvent) => void;
  onDragEnter: (event: DragEvent) => void;
}

/** One open book. This is the only file that draws pages with epub.js. */
export class Reader {
  title = "";
  private book: Book = ePub();
  // Each book gets its own box, so closing one can't disturb the next.
  private page = document.createElement("div");
  private rendition!: Rendition;
  private settings: Settings;
  private cfi = "";
  private measured = false;
  private closed = false;
  private redrawing: Promise<void> = Promise.resolve();

  static async open(bytes: ArrayBuffer, options: Options): Promise<Reader> {
    const reader = new Reader(options);
    try {
      await reader.start(bytes);
      return reader;
    } catch (error) {
      reader.close();
      throw error instanceof BookError ? error : new BookError(CANT_SHOW);
    }
  }

  private constructor(private options: Options) {
    this.settings = options.settings;
    this.page.className = "page";
    options.container.append(this.page);
  }

  private async start(bytes: ArrayBuffer): Promise<void> {
    const { startAt, onKey, onDragEnter } = this.options;

    await withTimeLimit(this.book.open(bytes, "binary"));
    this.title = this.book.packaging.metadata.title;

    // Each chapter is drawn in an iframe. epub.js sandboxes it, and leaving
    // allowScriptedContent off means scripts inside a book never run.
    this.rendition = this.book.renderTo(this.page, {
      width: "100%",
      height: "100%",
      flow: "paginated",
      spread: "none",
      allowScriptedContent: false,
    });

    // Add our colours and text size to each chapter just before it's drawn, so the page
    // breaks are worked out with the right text size from the start.
    this.book.spine.hooks.serialize.register((_html: string, section: { output: string }) => {
      const style = `<style>${pageCss(this.settings)}</style>`;
      section.output = section.output.replace("</head>", () => `${style}</head>`);
    });

    // Key presses and dragged files over the page go to the iframe, so listen there too.
    this.rendition.on("keydown", onKey);
    this.rendition.hooks.content.register((contents: { document: Document }) => {
      contents.document.addEventListener("dragenter", onDragEnter);
    });
    this.rendition.on("relocated", (location: Location) => this.moved(location));

    try {
      await this.show(startAt);
    } catch (error) {
      if (!startAt) throw error;
      await this.show(); // The saved place no longer works, so start at the beginning.
    }
    void this.measure();
  }

  chapters(): Promise<Chapter[]> {
    return loadChapters(this.book);
  }

  next(): void {
    void this.rendition.next();
  }

  previous(): void {
    void this.rendition.prev();
  }

  goTo(href: string): Promise<void> {
    return this.show(href);
  }

  /** Redraws the current page with new settings. */
  apply(settings: Settings): Promise<void> {
    this.settings = settings;
    // One redraw at a time, in case someone presses the size button quickly.
    this.redrawing = this.redrawing.catch(() => {}).then(() => {
      if (this.closed) return;
      this.rendition.clear();
      return this.show(this.cfi || undefined);
    });
    return this.redrawing;
  }

  close(): void {
    this.closed = true;
    try {
      this.book.destroy();
    } catch {
      // epub.js can trip over a book that never finished opening. Remove its page anyway.
    }
    this.page.remove();
  }

  private async show(target?: string): Promise<void> {
    // epub.js announces a failed page as an event and never settles its promise.
    let onError = (_error: unknown) => {};
    const failed = new Promise<never>((_, reject) => (onError = reject));
    this.rendition.on("displayerror", onError);
    try {
      await withTimeLimit(Promise.race([this.rendition.display(target), failed]));
    } finally {
      this.rendition.off("displayerror", onError);
    }
  }

  private moved({ start, end, atEnd }: Location): void {
    if (this.closed) return;

    // Changing the text size moves the page breaks. Keep the old place while it's still on
    // the page, or each change would creep back towards the start of the book.
    const cfi = new EpubCFI();
    const stillOnPage =
      this.cfi !== "" &&
      cfi.compare(this.cfi, start.cfi) >= 0 &&
      cfi.compare(this.cfi, end.cfi) <= 0;
    if (!stillOnPage) this.cfi = start.cfi;

    const percent = atEnd ? 100 : Math.round(start.percentage * 100);
    this.options.onMove({
      cfi: this.cfi,
      index: start.index,
      percent: this.measured ? percent : null,
    });
  }

  /**
   * Splits the whole book into equal pieces of text so progress can be a true percentage.
   * Long books take a few seconds, so this runs after the first page is on screen.
   */
  private async measure(): Promise<void> {
    try {
      await this.book.locations.generate(500);
      if (this.closed) return;
      this.measured = true;
      await this.rendition.reportLocation();
    } catch {
      // Progress stays hidden. Everything else still works.
    }
  }
}

/** The styles Folio Reader adds to every page of a book. */
export function pageCss({ theme, textSize }: Settings): string {
  const { paper, ink, link } = PAGE_COLOURS[theme];
  const css = `
    html { background: ${paper} !important; font-size: ${textSize}% !important; }
    :where(body) { color: ${ink}; font-family: Georgia, serif; line-height: 1.6; }
    :where(a) { color: ${link}; }`;
  if (theme === "light") return css;

  // Books often set black text or white boxes of their own, which vanish on a dark page.
  return `${css}
    body { color: ${ink} !important; background: transparent !important; }
    body * { color: inherit !important; background-color: transparent !important; }
    body a, body a * { color: ${link} !important; }`;
}

function withTimeLimit<T>(work: Promise<T>, seconds = 20): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new BookError(TOO_SLOW)), seconds * 1000);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}
