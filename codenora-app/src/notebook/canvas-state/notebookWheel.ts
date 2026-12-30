// The notebook is a sibling overlay. Route gestures to its own board only.
export function forwardNotebookWheel(node: HTMLElement, event: WheelEvent) {
  const win = node.ownerDocument.defaultView;
  const canvas = node
    .closest(".shared-whiteboard-canvas-root")
    ?.querySelector("canvas.excalidraw__canvas.interactive");
  if (!win || !canvas) {
    return;
  }

  const forwarded = new win.WheelEvent("wheel", {
    deltaX: event.deltaX,
    deltaY: event.deltaY,
    deltaMode: event.deltaMode,
    clientX: event.clientX,
    clientY: event.clientY,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    bubbles: true,
    cancelable: true,
  });
  if (!canvas.dispatchEvent(forwarded) && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
  }
}

// React delegates wheel events passively. Capture pinch and modified wheel
// before nested editors so the browser doesn't also zoom the whole page.
export function listenForNotebookZoom(layer: HTMLElement) {
  const onWheel = (event: WheelEvent) => {
    if (event.ctrlKey || event.metaKey) {
      forwardNotebookWheel(layer, event);
      event.stopPropagation();
    }
  };
  layer.addEventListener("wheel", onWheel, { capture: true, passive: false });
  return () => layer.removeEventListener("wheel", onWheel, true);
}
