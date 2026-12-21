import ePub from "epubjs";

// Where we remember the reader's place. Later this moves to a server (the "Sync" step).
const POSITION_KEY = "folio:position:book.epub";

// 1. Open the book. An EPUB is just a zip of HTML chapters plus a manifest.
const book = ePub("/book.epub");

// 2. Draw it into the #viewer box, one screen-sized page at a time.
const rendition = book.renderTo("viewer", {
  width: "100%",
  height: "100%",
  flow: "paginated",
  spread: "none",
});

// 3. Reopen where the reader left off. A CFI is a standard address for an exact spot
//    in the text: the "locator" from the design doc. No saved CFI = start of the book.
const saved = localStorage.getItem(POSITION_KEY) ?? undefined;
rendition.display(saved);

// 4. Every time the page changes, save the new position and show it.
const status = document.getElementById("status")!;
rendition.on("relocated", (location: { start: { cfi: string; href: string } }) => {
  localStorage.setItem(POSITION_KEY, location.start.cfi);
  status.textContent = `${location.start.href} · saved`;
});

// 5. Page turning: buttons and arrow keys.
const next = () => rendition.next();
const prev = () => rendition.prev();
document.getElementById("next")!.addEventListener("click", next);
document.getElementById("prev")!.addEventListener("click", prev);

const onKey = (e: KeyboardEvent) => {
  if (e.key === "ArrowRight") next();
  if (e.key === "ArrowLeft") prev();
};
document.addEventListener("keydown", onKey);
rendition.on("keydown", onKey); // the book renders in an iframe, so listen there too
