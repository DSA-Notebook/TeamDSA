/**
 * Keeps conditionally rendered panels/dropdowns/sidebars mounted during their
 * exit animation so they animate out smoothly instead of vanishing abruptly.
 */

import { useEffect, useState } from "react";

export function useAnimatedPresence(
  isOpen: boolean,
  exitDurationMs = 220,
): { shouldRender: boolean; state: "open" | "closing" } {
  const [rendered, setRendered] = useState(isOpen);
  const [state, setState] = useState<"open" | "closing">(
    isOpen ? "open" : "closing",
  );

  useEffect(() => {
    if (isOpen) {
      setRendered(true);
      setState("open");
      return;
    }
    if (!rendered) {
      return;
    }
    setState("closing");
    const timer = setTimeout(() => {
      setRendered(false);
    }, exitDurationMs);
    return () => clearTimeout(timer);
  }, [isOpen, rendered, exitDurationMs]);

  return { shouldRender: rendered, state };
}
