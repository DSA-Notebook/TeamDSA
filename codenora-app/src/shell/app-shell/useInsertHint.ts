import React from "react";

import type { useDsaMcpBridge } from "../../dsa-mcp/useDsaMcpBridge";

const hints: Record<string, string> = {
  create_array:
    "Double-click a value to edit it. Select a cell to edit the array or add a pointer.",
  assemble_structure:
    "Select a node to see its actions. Drag a connector to link nodes.",
  load_pattern: "Open Trace to move pointers and record your own steps.",
  create_dp_table: "Double-click a cell to edit its value.",
  create_pointer: "Open Trace to step through pointer positions.",
};

export function useInsertHint(
  execute: ReturnType<typeof useDsaMcpBridge>["executeDsaAction"],
  win?: Window,
) {
  const [hint, setHint] = React.useState("");
  const seen = React.useRef(new Set<string>());
  React.useEffect(() => {
    if (!hint || !win) {
      return;
    }
    const dismiss = () => setHint("");
    const timer = win.setTimeout(dismiss, 6000);
    win.addEventListener("pointerdown", dismiss, { once: true });
    win.addEventListener("keydown", dismiss, { once: true });
    return () => {
      win.clearTimeout(timer);
      win.removeEventListener("pointerdown", dismiss);
      win.removeEventListener("keydown", dismiss);
    };
  }, [hint, win]);
  const insertComponent: typeof execute = (tool, args, point) => {
    const result = execute(tool, args, point);
    if (result.ok && hints[tool] && !seen.current.has(tool)) {
      seen.current.add(tool);
      setHint(hints[tool]);
    }
    return result;
  };
  return { hint, insertComponent };
}
