export interface ViewportSize {
  width: number;
  height: number;
}

export function viewportCssSize(host: HTMLElement): ViewportSize {
  const rect = host.getBoundingClientRect();
  return {
    width: Math.max(1, rect.width),
    height: Math.max(1, rect.height),
  };
}

/** Observe viewport element size. jsdom and older browsers may lack ResizeObserver. */
export function observeViewportResize(host: HTMLElement, onResize: () => void): () => void {
  if (typeof ResizeObserver === "undefined") return () => {};
  const observer = new ResizeObserver(() => onResize());
  observer.observe(host);
  return () => observer.disconnect();
}
