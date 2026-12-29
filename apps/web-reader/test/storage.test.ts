import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { clampTextSize, loadPlace, loadSettings, savePlace, saveSettings } from "../src/storage";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

test("each book keeps its own place", () => {
  savePlace("book-a", "place in a");
  savePlace("book-b", "place in b");
  expect(loadPlace("book-a")).toBe("place in a");
  expect(loadPlace("book-b")).toBe("place in b");
  expect(loadPlace("book-c")).toBeUndefined();
});

test("settings come back as they were saved", () => {
  saveSettings({ theme: "dark", textSize: 130 });
  expect(loadSettings(false)).toEqual({ theme: "dark", textSize: 130 });
});

test("the first visit follows the device's theme", () => {
  expect(loadSettings(true)).toEqual({ theme: "dark", textSize: 100 });
  expect(loadSettings(false)).toEqual({ theme: "light", textSize: 100 });
});

test.each(["not json", "null", '{"theme":"pink","textSize":"huge"}'])(
  "falls back to the defaults when the saved settings are %s",
  (saved) => {
    localStorage.setItem("folio:settings", saved);
    expect(loadSettings(false)).toEqual({ theme: "light", textSize: 100 });
  },
);

test("text size stays within its limits", () => {
  expect(clampTextSize(10)).toBe(80);
  expect(clampTextSize(120)).toBe(120);
  expect(clampTextSize(900)).toBe(200);
});

test("keeps working when the browser refuses to store anything", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(() => savePlace("book", "place")).not.toThrow();
  expect(loadPlace("book")).toBeUndefined();
  expect(loadSettings(false).theme).toBe("light");
});
