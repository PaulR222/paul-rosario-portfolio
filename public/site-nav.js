// The Next.js pages and the standalone golf page share this disclosure.
function closeOutsideArchive(event) {
  const archive = document.querySelector(".site-nav-archive[open]");
  if (archive && !archive.contains(event.target)) archive.open = false;
}

document.addEventListener("pointerdown", closeOutsideArchive);
document.addEventListener("focusin", closeOutsideArchive);
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  const archive = document.querySelector(".site-nav-archive[open]");
  if (archive) {
    archive.open = false;
    archive.querySelector("summary").focus({ preventScroll: true });
  }
});
