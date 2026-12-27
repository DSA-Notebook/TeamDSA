import React, { useEffect, useState } from "react";
import type {
  AppState,
  ExcalidrawImperativeAPI as API,
} from "@excalidraw/excalidraw/types";
import type { NotebookPageRecord as Page } from "../platform/storage/notebookStore";
import type {
  NotebookBlock,
  SectionBlock,
  ProblemBlock,
} from "./notebookTypes";
import {
  arrangeWorkspace,
  restoreLayout,
  type LayoutPreset,
} from "../../../server/dsa/workspaceLayout";
import { blockBounds, revealNotebookArea, pageBounds } from "./notebookLayout";
import { createNotebookBlock, getBlocksInsideSection } from "./notebookUtils";
import { studyBlock } from "./notebookTransfer";
import { firstInput, problemOf, resetRegion } from "./approaches";
import { ApproachBar } from "./ApproachViews";
import type { AddPageOptions } from "../components/whiteboard/WhiteboardPagesBar";
import type { DsaNotebookState } from "../../../server/dsa/dsaStateModel";

type View = Pick<AppState, "scrollX" | "scrollY" | "zoom">;
export function useWorkspaceTools({
  page,
  pages,
  blocks,
  api,
  doc,
  change,
  restore,
  update,
  add,
  go,
  closePanels,
  reducedMotion,
}: {
  page?: Page;
  pages: Page[];
  blocks: NotebookBlock[];
  api: API | null;
  doc?: Document | null;
  change: (blocks: NotebookBlock[]) => void;
  restore: (state: DsaNotebookState) => void;
  update: (meta: Partial<Page>) => void;
  add: (input: AddPageOptions) => void;
  go: (id: string) => void;
  closePanels: () => void;
  reducedMotion: boolean;
}) {
  const [focus, setFocus] = useState<{
    id: string;
    pageId: string;
    view: View;
  }>();
  const [previous, setPrevious] = useState<{
    blocks: NotebookBlock[];
    view: View;
    pageId: string;
  }>();
  const [message, setMessage] = useState("");
  const win = doc?.defaultView;
  const key = page?.lessonId + "/" + page?.id;
  useEffect(() => {
    setPrevious(undefined);
    setFocus(undefined);
    setMessage("");
  }, [key]);
  useEffect(() => {
    if (!win || !message) return;
    const t = win.setTimeout(() => setMessage(""), 4000);
    return () => win.clearTimeout(t);
  }, [message, win]);
  function view() {
    const { scrollX, scrollY, zoom } = api!.getAppState();
    return { scrollX, scrollY, zoom };
  }
  function exit() {
    if (focus?.pageId === key && api && !api.isDestroyed) {
      api.setViewport(null);
      api.updateScene({ appState: focus.view });
    }
    setFocus(undefined);
  }
  useEffect(() => {
    if (!focus || !doc) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") exit();
    };
    doc.addEventListener("keydown", escape);
    return () => doc.removeEventListener("keydown", escape);
  }, [focus, doc, api, key]);
  const target =
    focus?.pageId === key ? blocks.find((b) => b.id === focus.id) : undefined;
  const related = target
    ? new Set([
        target.id,
        ...(target.kind === "section"
          ? getBlocksInsideSection(blocks, target.id).map((b) => b.id)
          : []),
      ])
    : undefined;
  function spotlight(b: SectionBlock | ProblemBlock) {
    if (!api) return;
    closePanels();
    setFocus({ id: b.id, pageId: key, view: focus?.view ?? view() });
    api.setViewport({
      target: blockBounds(b),
      fit: "scale-down",
      offsets: { top: 116, left: 50, right: 50, bottom: 104 },
      animation: reducedMotion ? false : { duration: 200 },
    });
  }
  function bundle(section: SectionBlock, action: "reset" | "export") {
    if (!page || !api) return;
    if (action === "export" && doc && win) {
      const content = [
        section,
        ...getBlocksInsideSection(blocks, section.id).sort((a, b) => a.y - b.y),
      ].map(studyBlock);
      if (
        getBlocksInsideSection(blocks, section.id).some(
          (b) => b.kind === "checkpoint",
        )
      )
        page.learningSession?.steps.forEach((s, i) =>
          content.push(
            "#### " + (i + 1) + ". " + s.title + "\n\n" + s.explanation,
          ),
        );
      const a = doc.createElement("a");
      a.href = win.URL.createObjectURL(
        new win.Blob([content.join("\n\n")], { type: "text/markdown" }),
      );
      a.download = (section.title || "section") + ".md";
      a.click();
      win.setTimeout(() => win.URL.revokeObjectURL(a.href), 1000);
      return;
    }
    const base =
      page.learningSession?.steps[0]?.initialSnapshot ?? page.initialInput;
    const next =
      page.dsaState &&
      base &&
      resetRegion(page.dsaState, base, section, api.getSceneElements());
    if (next) {
      restore(next);
      setMessage("Section reset · Undo with Ctrl / ⌘ Z");
    } else setMessage("No recorded DSA input in this section");
  }
  function organize(preset: LayoutPreset) {
    if (!api || !page || !blocks.length) return;
    const measured: Record<string, number> = {};
    doc
      ?.querySelectorAll<HTMLElement>("[data-notebook-block]")
      .forEach((el) => {
        measured[el.dataset.notebookBlock!] = el.offsetHeight;
      });
    const obstacles = api
      .getSceneElements()
      .map(({ x, y, width, height }) => ({ x, y, width, height }));
    if (page.lessonLayout?.placement === "attached")
      obstacles.push({ ...page.lessonLayout, width: 400, height: 400 });
    const next = arrangeWorkspace(blocks, preset, obstacles, measured);
    setPrevious({ pageId: key, blocks, view: view() });
    closePanels();
    change(next);
    revealNotebookArea(api, pageBounds(next, api.getAppState().width), {
      force: true,
    });
  }
  const problem = problemOf(page);
  const siblings = page?.problemGroupId
    ? pages.filter((p) => p.problemGroupId === page.problemGroupId)
    : page
    ? [page]
    : [];
  function save(label: string, rename: boolean) {
    if (!page) return;
    const group = page.problemGroupId ?? page.id;
    const id = page.sharedProblemId ?? problem?.id;
    if (rename) {
      update({ approachLabel: label, name: label, updatedAt: Date.now() });
      return;
    }
    const initial = firstInput(page);
    update({
      problemGroupId: group,
      sharedProblemId: id,
      approachLabel: page.approachLabel ?? "Approach 1",
      name: page.approachLabel ?? "Approach 1",
      initialInput: initial,
      updatedAt: Date.now(),
    });
    add({
      name: label,
      approachLabel: label,
      problemGroupId: group,
      sharedProblemId: id,
      dsaState: initial,
      learningSession: null,
      notebookBlocks: problem
        ? [{ ...problem, pinned: true, collapsed: false }]
        : [],
    });
  }
  function compare() {
    if (!api) return;
    const existing = blocks.find((b) => b.kind === "comparison");
    const x =
      Math.max(
        0,
        ...blocks.map((b) => b.x + b.width),
        ...api.getSceneElements().map((el) => el.x + el.width),
      ) + 48;
    const shared = siblings
      .flatMap((p) => p.notebookBlocks ?? [])
      .find((v) => v.kind === "comparison");
    const b = {
      ideas: shared?.kind === "comparison" ? shared.ideas : undefined,
      ...(existing ?? createNotebookBlock("comparison", { x, y: 100 })),
      pageIds: siblings.map((p) => p.id),
    };

    change(
      existing ? blocks.map((v) => (v.id === b.id ? b : v)) : [...blocks, b],
    );
    closePanels();
    revealNotebookArea(
      api,
      blockBounds(api.getAppState().width <= 760 ? { ...b, width: 340 } : b),
      { force: true },
    );
  }
  const controls = (
    <>
      {focus?.pageId === key ? (
        <button className="nb-focus-exit" type="button" onClick={exit}>
          Exit Focus · Esc
        </button>
      ) : page && (problem || page.problemGroupId) ? (
        <ApproachBar
          key={key}
          pages={siblings}
          current={page}
          save={save}
          go={go}
          compare={compare}
        />
      ) : null}
      {message ? (
        <div className="nb-organized" role="status">
          {message}
        </div>
      ) : (
        previous?.pageId === key && (
          <div className="nb-organized" role="status">
            <span>Layout organized</span>
            <button
              type="button"
              onClick={() => {
                change(restoreLayout(blocks, previous.blocks));
                api?.setViewport(null);
                api?.updateScene({ appState: previous.view });
                setPrevious(undefined);
              }}
            >
              Restore previous layout
            </button>
            <button
              type="button"
              aria-label="Dismiss layout notice"
              onClick={() => setPrevious(undefined)}
            >
              ×
            </button>
          </div>
        )
      )}
    </>
  );
  return { controls, related, spotlight, bundle, organize, go };
}
