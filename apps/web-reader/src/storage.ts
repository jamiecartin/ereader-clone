// Everything Folio Reader remembers lives in this browser's localStorage. Nothing is sent
// anywhere. Browsers can refuse localStorage (some private modes do), and the reader should
// still work then, so every read and write goes through these two functions.
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not saved. Reading still works.
  }
}

// A place is a CFI, the EPUB standard's address for an exact spot in a book's text.
const placeKey = (bookId: string) => `folio:position:${bookId}`;

export const loadPlace = (bookId: string) => read(placeKey(bookId)) ?? undefined;
export const savePlace = (bookId: string, cfi: string) => write(placeKey(bookId), cfi);

export interface Settings {
  theme: "light" | "dark";
  /** Text size as a percentage of the book's own size. */
  textSize: number;
}

const SETTINGS_KEY = "folio:settings";
export const TEXT_SIZE = { min: 80, max: 200, step: 10, normal: 100 };

export function clampTextSize(size: number): number {
  return Math.min(TEXT_SIZE.max, Math.max(TEXT_SIZE.min, size));
}

export function loadSettings(prefersDark: boolean): Settings {
  const settings: Settings = { theme: prefersDark ? "dark" : "light", textSize: TEXT_SIZE.normal };
  try {
    // Saved data can be old or edited by hand, so only use the parts that make sense.
    const saved = JSON.parse(read(SETTINGS_KEY) ?? "{}");
    if (saved.theme === "light" || saved.theme === "dark") settings.theme = saved.theme;
    if (Number.isFinite(saved.textSize)) settings.textSize = clampTextSize(saved.textSize);
  } catch {
    // Unreadable settings: keep the defaults.
  }
  return settings;
}

export function saveSettings(settings: Settings): void {
  write(SETTINGS_KEY, JSON.stringify(settings));
}
