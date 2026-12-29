import { expect, test, type Page } from "@playwright/test";
import { makeEpub } from "../test/make-epub";

const book = async (name: string, changes?: Record<string, string | null>) => ({
  name,
  mimeType: "application/epub+zip",
  buffer: Buffer.from(await makeEpub(changes)),
});

/** What the open book says, and how big its text is. Books sit in a frame of their own. */
const bookPage = (page: Page) =>
  page.evaluate(() => {
    const frame = document.querySelector<HTMLIFrameElement>("#viewer iframe");
    const root = frame?.contentDocument?.documentElement;
    return { text: root?.textContent ?? "", textSize: root ? getComputedStyle(root).fontSize : "" };
  });

const expectText = (page: Page, text: string) =>
  expect.poll(async () => (await bookPage(page)).text).toContain(text);
const textSize = async (page: Page) => (await bookPage(page)).textSize;

const savedPlaces = (page: Page) => page.evaluate(() => JSON.stringify(localStorage));

/** How far the book has been scrolled sideways, which is how epub.js turns pages. */
const pageOffset = (page: Page) =>
  page.locator("#viewer .epub-container").evaluate((element) => element.scrollLeft);

/** The book is laid out once for the space it has, so that space must not change afterwards. */
const expectNothingCutOff = async (page: Page) => {
  const heights = await page.evaluate(() =>
    ["#viewer", "#viewer .epub-container"].map((name) => document.querySelector(name)?.clientHeight),
  );
  expect(heights[1]).toBe(heights[0]);
};

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("#title")).toHaveText("The Lighthouse Keeper's Ledger");
  await expectText(page, "Mara found the ledger");
});

test("jumps to a chapter and is still there after a reload", async ({ page }, testInfo) => {
  await page.screenshot({ path: testInfo.outputPath("reading.png") });

  await page.getByRole("button", { name: "Contents" }).click();
  await page.screenshot({ path: testInfo.outputPath("contents.png") });
  await page.getByRole("button", { name: "The Storm" }).click();
  await expect(page.locator("#chapter")).toHaveText("The Storm");

  await page.reload();
  await expect(page.locator("#chapter")).toHaveText("The Storm");
});

test("opens your own book and keeps a separate place for it", async ({ page }) => {
  await page.locator("#file").setInputFiles(await book("mine.epub"));
  await expect(page.locator("#title")).toHaveText("Test Book");
  await expectText(page, "Some words to read.");
  // The chapter name appears once the first page is saved as your place. Without this wait,
  // that save could be mistaken for the page turn below.
  await expect(page.locator("#chapter")).toHaveText("First chapter");

  // Read on a little with the keyboard, then leave and come back.
  const before = await savedPlaces(page);
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => savedPlaces(page)).not.toBe(before);
  const place = await pageOffset(page);
  expect(place).toBeGreaterThan(0);

  await page.reload();
  await expect(page.locator("#title")).toHaveText("The Lighthouse Keeper's Ledger");
  await expect(page.locator("#chapter")).toHaveText("The Ledger");
  await page.locator("#file").setInputFiles(await book("renamed.epub"));
  await expect(page.locator("#title")).toHaveText("Test Book");
  await expect.poll(() => pageOffset(page)).toBe(place);
});

test("explains a bad file and keeps the current book open", async ({ page }) => {
  await page.locator("#file").setInputFiles({
    name: "notes.epub",
    mimeType: "application/epub+zip",
    buffer: Buffer.from("this is not a book"),
  });
  await expect(page.getByRole("alert")).toContainText("isn't an EPUB");
  await expectNothingCutOff(page);
  await expectText(page, "Mara found the ledger");
});

test("remembers text size and theme", async ({ page }, testInfo) => {
  const before = await textSize(page);

  await page.getByRole("button", { name: "Larger text" }).click();
  await page.getByRole("button", { name: "Use dark theme" }).click();
  await expect.poll(() => textSize(page)).not.toBe(before);

  await page.reload();
  await expectText(page, "Mara found the ledger");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await textSize(page)).not.toBe(before);
  await page.screenshot({ path: testInfo.outputPath("dark.png") });
});

test("a book can't run scripts or load anything from the internet", async ({ page }) => {
  const outside: string[] = [];
  await page.route("https://example.com/**", (route) => {
    outside.push(route.request().url());
    return route.abort();
  });

  const hostile = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Hostile</title></head><body>
    <h1>Hostile chapter</h1>
    <script>parent.document.title = "hacked";</script>
    <img src="missing.png" onerror="parent.document.title = 'hacked'" alt=""/>
    <img src="https://example.com/tracker.png" alt=""/>
  </body></html>`;
  await page.locator("#file").setInputFiles(await book("hostile.epub", { "book/parts/text/one.xhtml": hostile }));

  await expectText(page, "Hostile chapter");
  await page.waitForTimeout(500); // Time for a script or an image to misbehave.
  await expect(page).toHaveTitle("Test Book · Folio Reader");
  expect(outside).toEqual([]);
});

test("fits the screen without scrolling sideways", async ({ page }) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.getByRole("button", { name: "Next" })).toBeInViewport();

  await expect(page.locator("#percent")).not.toBeEmpty();
  await expectNothingCutOff(page);

  const top = async (name: string) =>
    (await page.getByRole("button", { name }).boundingBox())?.y;
  expect(await top("Use dark theme")).toBe(await top("Contents")); // One row of buttons.
});
