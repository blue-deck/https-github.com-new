let holders = 0;
let before = { overflow: "", paddingRight: "" };

/**
 * Keeps the page still while a window lies above it. Returns what lets it
 * scroll again; several windows may hold it at the same time.
 */
export function holdPageScroll() {
  const page = document.documentElement;
  if (holders === 0) {
    const scrollbar = window.innerWidth - page.clientWidth;
    before = {
      overflow: page.style.overflow,
      paddingRight: page.style.paddingRight,
    };
    page.style.overflow = "hidden";
    // The page must not jump sideways when its scrollbar disappears.
    if (scrollbar > 0) page.style.paddingRight = `${scrollbar}px`;
  }
  holders += 1;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    holders -= 1;
    if (holders === 0) Object.assign(page.style, before);
  };
}
