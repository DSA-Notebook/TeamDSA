import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { NotebookWorkspaceBar } from "../../codenora-app/src/components/whiteboard/NotebookWorkspaceBar";
import { WhiteboardBottomPrompts } from "../../codenora-app/src/shell/app-shell/WhiteboardFloatingPrompts";
import { shortcutLabels } from "../../codenora-app/src/studio/shortcutLabels";

import type { NotebookRecord } from "../../codenora-app/src/platform/storage/notebookStore";

vi.mock("@excalidraw/excalidraw", () => ({}));

describe("Notebook editor shell", () => {
  it("offers an editable backup alongside a browser-local link and reports blocked copies", async () => {
    const { container, rerender } = render(<div />);
    const doc = container.ownerDocument;
    const win = doc.defaultView!;
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("denied"));
    const original = Object.getOwnPropertyDescriptor(
      win.navigator,
      "clipboard",
    );
    Object.defineProperty(win.navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    try {
      rerender(
        <NotebookWorkspaceBar
          activeNotebook={
            {
              id: "n/1",
              title: "Practice",
              pages: [],
              ownerType: "guest",
            } as unknown as NotebookRecord
          }
          onSelectNotebook={vi.fn()}
          excalidrawAPI={null}
          ownerDocument={doc}
          ownerWindow={win}
          variant="topbar"
        />,
      );
      expect(screen.getByText("Saved locally")).toBeInTheDocument();
      fireEvent.click(screen.getByTestId("workspace-actions-menu-btn"));
      expect(screen.getByText(/share an editable copy/)).toBeInTheDocument();
      expect(
        screen.getByText(/only in this browser profile/),
      ).toBeInTheDocument();
      fireEvent.click(screen.getByText("Copy local link"));
      expect(await screen.findByText("Local link copied")).toBeInTheDocument();
      expect(writeText).toHaveBeenCalledWith(
        `${win.location.origin}/whiteboard?notebook=n%2F1`,
      );
      fireEvent.click(screen.getByTestId("workspace-actions-menu-btn"));
      fireEvent.click(screen.getByText("Copy local link"));
      expect(await screen.findByText("Couldn’t copy link")).toBeInTheDocument();
    } finally {
      if (original) {
        Object.defineProperty(win.navigator, "clipboard", original);
      } else {
        Reflect.deleteProperty(win.navigator, "clipboard");
      }
    }
  });

  it("allows starting a note, problem or example and dismissing canvas tips", () => {
    const startWriting = vi.fn();
    const onStartProblem = vi.fn();
    const onStartExample = vi.fn();
    render(
      <WhiteboardBottomPrompts
        workspaceRelated={false}
        hidingSolution={false}
        dsaMcpStatus={{ learningSession: null } as any}
        isLessonDismissed={false}
        setIsLessonDismissed={vi.fn()}
        attached={false}
        lessonOffscreen={false}
        standaloneApi={null}
        layout={undefined}
        hasCanvasContent={false}
        isPaletteOpen={false}
        isVarPanelOpen={false}
        startWriting={startWriting}
        onStartProblem={onStartProblem}
        onStartExample={onStartExample}
      />,
    );
    fireEvent.click(screen.getByText("Write a note"));
    fireEvent.click(screen.getByText("Solve a problem"));
    fireEvent.click(screen.getByText("Try binary search"));
    expect(startWriting).toHaveBeenCalledOnce();
    expect(onStartProblem).toHaveBeenCalledOnce();
    expect(onStartExample).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByLabelText("Dismiss canvas tips"));
    expect(screen.queryByTestId("dsa-empty-state")).toBeNull();
  });

  it("uses platform-specific modifier names", () => {
    expect(
      shortcutLabels({ navigator: { platform: "MacIntel" } } as Window),
    ).toEqual({ command: "⌘", alt: "Option" });
    expect(
      shortcutLabels({ navigator: { platform: "Linux x86_64" } } as Window),
    ).toEqual({ command: "Ctrl", alt: "Alt" });
  });
});
