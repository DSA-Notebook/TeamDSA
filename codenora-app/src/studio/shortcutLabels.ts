export function shortcutLabels(win?: Window | null) {
  const apple = /Mac|iPhone|iPad|iPod/i.test(win?.navigator.platform ?? "");
  return { command: apple ? "⌘" : "Ctrl", alt: apple ? "Option" : "Alt" };
}
