import React from "react";
import { DsaStateEngine } from "../../server/dsa/dsaStateModel";
import { createDefaultPage } from "../../codenora-app/src/platform/storage/notebookStore";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { WhiteboardPagesBar } from "../../codenora-app/src/components/whiteboard/WhiteboardPagesBar";

describe("WhiteboardPagesBar — Multi-Page Management & Section Drawer", () => {
  const mockApi: any = {
    isDestroyed: false,
    getSceneElements: vi.fn(() => []),
    updateScene: vi.fn(),
  };

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("renders the compact bottom arrow trigger initially collapsed", () => {
    render(<WhiteboardPagesBar excalidrawAPI={mockApi} role="teacher" />);
    const triggerBtn = screen.getByTestId("whiteboard-pages-trigger-btn");
    expect(triggerBtn).toBeDefined();
    expect(screen.queryByTestId("whiteboard-pages-drawer")).toBeNull();
  });

  it("expands the pages drawer upward when trigger button is clicked", () => {
    render(<WhiteboardPagesBar excalidrawAPI={mockApi} role="teacher" />);
    const triggerBtn = screen.getByTestId("whiteboard-pages-trigger-btn");
    fireEvent.click(triggerBtn);

    const drawer = screen.getByTestId("whiteboard-pages-drawer");
    expect(drawer).toBeDefined();
    expect(screen.getByText(/Whiteboard Pages/i)).toBeDefined();
  });

  it("allows teacher to add a new page", () => {
    render(<WhiteboardPagesBar excalidrawAPI={mockApi} role="teacher" />);
    fireEvent.click(screen.getByTestId("whiteboard-pages-trigger-btn"));

    const addBtn = screen.getByTestId("add-whiteboard-page-btn");
    fireEvent.click(addBtn);

    // Initial 3 starter pages + 1 added page = 4 pages
    expect(screen.getByText(/Whiteboard Pages \(4\)/i)).toBeDefined();
    expect(mockApi.updateScene).toHaveBeenCalledWith(
      expect.objectContaining({ elements: [], commitToHistory: true }),
    );
  });

  it("restores the notebook page by id and duplicates its live state without sharing references", () => {
    const pages = [createDefaultPage("nb", "First"), createDefaultPage("nb", "Second", 1)];
    const engine = new DsaStateEngine("nb", pages[1].id);
    engine.loadPattern({ pattern: "binary_search" });
    const state = engine.getSnapshot();
    const onPagesChange = vi.fn();
    render(<WhiteboardPagesBar excalidrawAPI={mockApi} lessonId="nb"
      initialPageId={pages[1].id} initialPages={pages} currentState={state}
      onPagesChange={onPagesChange} />);
    const trigger = screen.getByTestId("whiteboard-pages-trigger-btn");
    expect(trigger).toHaveTextContent("Second");
    fireEvent.click(trigger);
    fireEvent.click(screen.getAllByTitle("Duplicate Page")[1]);
    const [result, active] = onPagesChange.mock.calls.at(-1)!;
    expect(active).toBe(pages[1].id);
    expect(result[2].dsaState.pageId).toBe(result[2].id);
    expect(result[2].dsaState.structures).toEqual(state.structures);
    expect(result[2].dsaState.structures.nums).not.toBe(state.structures.nums);
    fireEvent.click(screen.getByTestId(`whiteboard-page-card-${result[2].id}`));
    expect(trigger).toHaveTextContent("Second (Copy)");
    // Notebook scenes are switched atomically by the bridge.
    expect(mockApi.updateScene).not.toHaveBeenCalled();
  });

  it("switches pages cleanly and calls updateScene with page elements", () => {
    render(<WhiteboardPagesBar excalidrawAPI={mockApi} role="teacher" />);
    fireEvent.click(screen.getByTestId("whiteboard-pages-trigger-btn"));

    const page2Card = screen.getByTestId("whiteboard-page-card-page_concept_2");
    fireEvent.click(page2Card);

    expect(mockApi.updateScene).toHaveBeenCalled();
  });

  it("restricts page management controls for students (read-only / view published)", () => {
    render(<WhiteboardPagesBar excalidrawAPI={mockApi} role="student" />);
    fireEvent.click(screen.getByTestId("whiteboard-pages-trigger-btn"));

    expect(screen.queryByTestId("add-whiteboard-page-btn")).toBeNull();
  });
});
