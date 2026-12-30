/**
 * Unified Keyboard Shortcuts Modal
 */

import React from "react";
import { shortcutLabels } from "./shortcutLabels";
import { SmartZeroModal } from "../platform/ui/SmartZeroModal";

export interface UnifiedShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

const groups = ({ command, alt }: ReturnType<typeof shortcutLabels>) => [
  {
    title: "Tools",
    items: [
      { label: "Select tool", keys: "V" },
      { label: "Hand / pan", keys: "H" },
      { label: "Write note", keys: `T / ${alt}+N` },
      { label: "Pen / ink", keys: "P" },
      { label: "Eraser", keys: "E" },
      { label: "Rectangle / Ellipse", keys: "R / O" },
      { label: "Arrow / Line", keys: "A / L" },
      { label: "Add section", keys: "S" },
    ],
  },
  {
    title: "Workspace & DSA",
    items: [
      { label: "Command palette", keys: `${command} + K` },
      { label: "Insert DSA menu", keys: "D" },
      { label: "Variables & trace", keys: "F" },
      { label: "Undo", keys: `${command} + Z` },
      { label: "Redo", keys: `${command} + Shift + Z` },
      { label: "Edit cell or node", keys: "Double-click" },
      { label: "Step selected pointer", keys: "← / →" },
      { label: "Open shortcuts", keys: "?" },
    ],
  },
];

export const UnifiedShortcutsModal: React.FC<UnifiedShortcutsModalProps> = ({
  isOpen,
  onClose,
  ownerDocument,
  ownerWindow,
}) => {
  return (
    <SmartZeroModal
      isOpen={isOpen}
      onClose={onClose}
      title="Keyboard shortcuts"
      subtitle="Single-key shortcuts pause automatically while typing."
      maxWidth={560}
      testId="studio-shortcuts-modal"
      ownerDocument={ownerDocument}
      ownerWindow={ownerWindow}
    >
      <div className="studio-shortcuts-grid">
        {groups(shortcutLabels(ownerWindow ?? ownerDocument?.defaultView)).map((group) => (
          <div key={group.title}>
            <h4>{group.title}</h4>
            <ul>
              {group.items.map((item) => (
                <li key={item.label}>
                  <span>{item.label}</span>
                  <kbd>{item.keys}</kbd>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </SmartZeroModal>
  );
};
