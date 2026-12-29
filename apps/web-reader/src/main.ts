import "./style.css";
import { chapterAt, type Chapter } from "./chapters";
import { BookError, bookId, checkEpub } from "./epub-file";
import { Reader, type Place } from "./reader";
import {
  TEXT_SIZE,
  clampTextSize,
  loadPlace,
  loadSettings,
  savePlace,
  saveSettings,
} from "./storage";

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const viewer = find("viewer");
const title = find("title");
const chapterName = find("chapter");
const percent = find("percent");
const progress = find<HTMLProgressElement>("progress");
const problem = find("problem");
const contents = find<HTMLDialogElement>("contents");
const contentsButton = find<HTMLButtonElement>("open-contents");
const filePicker = find<HTMLInputElement>("file");
const dropHint = find("drop-hint");
const themeButton = find("theme");

let reader: Reader | null = null;
let chapters: Chapter[] = [];
let place: Place | null = null;
let settings = loadSettings(matchMedia("(prefers-color-scheme: dark)").matches);

// ---- Opening a book ----

let latestRequest = 0;

async function openBook(getBytes: () => Promise<ArrayBuffer>, fallbackTitle: string) {
  const request = ++latestRequest;
  problem.hidden = true;
  try {
    const bytes = await getBytes();
    await checkEpub(bytes); // If this fails, the book that's already open stays open.
    const id = await bookId(bytes);
    if (request !== latestRequest) return; // Another book was picked in the meantime.

    reader?.close();
    reader = null;
    resetPage();

    const opened = await Reader.open(bytes, {
      container: viewer,
      settings,
      startAt: loadPlace(id),
      onMove: (newPlace) => {
        if (request !== latestRequest) return;
        place = newPlace;
        savePlace(id, newPlace.cfi);
        showProgress();
      },
      onKey: turnPageWithKeys,
      onDragEnter: showDropHint,
    });
    if (request !== latestRequest) return opened.close();

    reader = opened;
    title.textContent = opened.title || fallbackTitle;
    document.title = `${title.textContent} · Folio Reader`;

    const loaded = await opened.chapters();
    if (request !== latestRequest) return;
    chapters = loaded;
    contentsButton.disabled = chapters.length === 0;
    showProgress();
  } catch (error) {
    if (request !== latestRequest) return;
    if (!(error instanceof BookError)) console.error(error);
    showProblem(error instanceof BookError ? error.message : "Something went wrong opening that book.");
    if (!reader) title.textContent = "No book open";
  }
}

const openFile = (file: File) => openBook(() => file.arrayBuffer(), file.name);

const openSample = () =>
  openBook(async () => {
    const response = await fetch(`${import.meta.env.BASE_URL}book.epub`);
    if (!response.ok) throw new BookError("The sample book didn't load. You can still open your own.");
    return response.arrayBuffer();
  }, "Sample book");

function resetPage() {
  chapters = [];
  place = null;
  title.textContent = "Opening…";
  chapterName.textContent = "";
  percent.textContent = "";
  progress.value = 0;
  contentsButton.disabled = true;
}

function showProblem(message: string) {
  find("problem-text").textContent = message;
  problem.hidden = false;
}

find("dismiss").addEventListener("click", () => (problem.hidden = true));
find("open-file").addEventListener("click", () => filePicker.click());
filePicker.addEventListener("change", () => {
  const file = filePicker.files?.[0];
  if (file) void openFile(file);
  filePicker.value = ""; // So picking the same file again still counts as a change.
});

// ---- Drag and drop ----

// The book sits in an iframe, which would swallow a dropped file. The hint covers the whole
// window while a file is being dragged, so the drop always lands on our own page.
function showDropHint(event: DragEvent) {
  // Dragging selected text also counts as a drag. Only react to files.
  if (event.dataTransfer?.types.includes("Files")) dropHint.hidden = false;
}

document.addEventListener("dragenter", showDropHint);
dropHint.addEventListener("dragleave", () => (dropHint.hidden = true));
document.addEventListener("dragover", (event) => event.preventDefault());
document.addEventListener("drop", (event) => {
  event.preventDefault();
  dropHint.hidden = true;
  const file = event.dataTransfer?.files[0];
  if (file) void openFile(file);
});

// ---- Turning pages ----

function turnPageWithKeys(event: KeyboardEvent) {
  // Leave browser shortcuts such as Alt+Left alone, and the contents list while it's open.
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || contents.open) return;
  if (event.key === "ArrowRight" || event.key === "PageDown") reader?.next();
  if (event.key === "ArrowLeft" || event.key === "PageUp") reader?.previous();
}

document.addEventListener("keydown", turnPageWithKeys);
find("next").addEventListener("click", () => reader?.next());
find("previous").addEventListener("click", () => reader?.previous());

function showProgress() {
  if (!place) return;
  chapterName.textContent = chapterAt(chapters, place.index)?.label ?? "";
  percent.textContent = place.percent === null ? "" : `${place.percent}%`;
  progress.value = place.percent ?? 0;
}

// ---- Table of contents ----

function chapterList(items: Chapter[], current: Chapter | undefined): HTMLOListElement {
  const list = document.createElement("ol");
  for (const chapter of items) {
    const button = document.createElement("button");
    button.type = "button";
    // textContent, never innerHTML: chapter names come from the book, so they aren't trusted.
    button.textContent = chapter.label;
    if (chapter === current) button.setAttribute("aria-current", "true");
    button.addEventListener("click", () => {
      contents.close();
      reader?.goTo(chapter.href).catch(() => showProblem("That chapter couldn't be opened."));
    });

    const item = document.createElement("li");
    item.append(button);
    if (chapter.children.length > 0) item.append(chapterList(chapter.children, current));
    list.append(item);
  }
  return list;
}

contentsButton.addEventListener("click", () => {
  const current = place ? chapterAt(chapters, place.index) : undefined;
  find("chapter-list").replaceChildren(chapterList(chapters, current));
  contents.showModal();
  contents.querySelector<HTMLElement>("[aria-current]")?.focus();
});
find("close-contents").addEventListener("click", () => contents.close());

// ---- Text size and theme ----

function showSettings() {
  const dark = settings.theme === "dark";
  document.documentElement.dataset.theme = settings.theme;
  themeButton.textContent = dark ? "Light" : "Dark";
  themeButton.setAttribute("aria-label", dark ? "Use light theme" : "Use dark theme");
  find<HTMLButtonElement>("smaller").disabled = settings.textSize <= TEXT_SIZE.min;
  find<HTMLButtonElement>("larger").disabled = settings.textSize >= TEXT_SIZE.max;
}

function changeSettings(change: Partial<typeof settings>) {
  settings = { ...settings, ...change };
  saveSettings(settings);
  showSettings();
  reader?.apply(settings).catch(() => showProblem("The page couldn't be redrawn. Try reloading."));
}

const changeTextSize = (step: number) =>
  changeSettings({ textSize: clampTextSize(settings.textSize + step) });

find("smaller").addEventListener("click", () => changeTextSize(-TEXT_SIZE.step));
find("larger").addEventListener("click", () => changeTextSize(TEXT_SIZE.step));
themeButton.addEventListener("click", () =>
  changeSettings({ theme: settings.theme === "dark" ? "light" : "dark" }),
);

// ---- Start ----

showSettings();
void openSample();
