// Safari changes the visual viewport when the keyboard opens, but the layout
// viewport can stay full-height. Fit the chat to the actual available space.
export function bindMobileViewport(getMessageList, win = window) {
  const viewport = win.visualViewport;
  if (!viewport) return () => {};
  const root = win.document.documentElement;
  const mobile = win.matchMedia("(max-width: 680px)");
  let frame = 0;
  function sync() {
    if (!mobile.matches) {
      root.style.removeProperty("--app-viewport-height");
      root.style.removeProperty("--app-viewport-top");
      return;
    }
    // Do not interfere with intentional pinch-to-zoom.
    if (Math.abs(viewport.scale - 1) > 0.01) return;
    const list = getMessageList();
    const nearBottom = list && list.scrollHeight - list.clientHeight - list.scrollTop < 80;
    root.style.setProperty("--app-viewport-height", Math.round(viewport.height) + "px");
    root.style.setProperty("--app-viewport-top", Math.round(viewport.offsetTop) + "px");
    if (nearBottom) list.scrollTop = list.scrollHeight;
  }
  function schedule() {
    win.cancelAnimationFrame(frame);
    frame = win.requestAnimationFrame(sync);
  }
  viewport.addEventListener("resize", schedule);
  viewport.addEventListener("scroll", schedule);
  win.addEventListener("resize", schedule);
  sync();
  return () => {
    win.cancelAnimationFrame(frame);
    viewport.removeEventListener("resize", schedule);
    viewport.removeEventListener("scroll", schedule);
    win.removeEventListener("resize", schedule);
    root.style.removeProperty("--app-viewport-height");
    root.style.removeProperty("--app-viewport-top");
  };
}
