import { LearningSessionEngine } from "../../server/dsa/learningSessionModel";
import { defaultPreferences } from "../../server/dsa/studentPreferences";
import { describe, it, expect } from "vitest";
import IDBFactory from "fake-indexeddb/lib/FDBFactory";
import {
  flushLibrary,
  lastGoodCopy,
  library,
  openLibrary,
} from "../../codenora-app/src/platform/storage/notebookDatabase";
import {
  NOTEBOOKS_STORAGE_KEY,
  createNotebook,
  loadAllNotebooks,
  renameNotebook,
  syncNotebookPages,
} from "../../codenora-app/src/platform/storage/notebookStore";
import {
  backup,
  readBackup,
  importCopy,
  studyMarkdown,
} from "../../codenora-app/src/notebook/notebookTransfer";
import {
  createNotebookBlock,
  maskApproaches,
  searchNotebookAcrossPages,
} from "../../codenora-app/src/notebook/notebookUtils";
import { DsaStateEngine } from "../../server/dsa/dsaStateModel";

function tab(indexedDB = new IDBFactory()) {
  const map = new Map<string, string>();
  return {
    indexedDB,
    crypto: { randomUUID: () => "new-notebook" },
    localStorage: {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, s: string) => map.set(key, s),
      removeItem: (key: string) => map.delete(key),
    },
  } as unknown as Window;
}
const open = (win: Window) => openLibrary(win, NOTEBOOKS_STORAGE_KEY);
function settled(win: Window) {
  const lib = library(win)!;
  return new Promise<string>((resolve) => {
    const check = () => {
      if (lib.status !== "syncing") {
        lib.listeners.delete(check);
        resolve(lib.status);
      }
    };
    lib.listeners.add(check);
    check();
  });
}
describe("Offline notebooks", () => {
  it("migrates once and keeps the newest write after a burst of saves", async () => {
    const win = tab();
    const old = createNotebook({ title: "Legacy" }, win);
    await open(win);
    expect(win.localStorage.getItem(NOTEBOOKS_STORAGE_KEY)).toBeNull();
    expect(loadAllNotebooks(win)[0]).toMatchObject({ id: old.id });
    renameNotebook(old.id, "Edit", win);
    renameNotebook(old.id, "Latest", win);
    expect(library(win)?.status).toBe("syncing");
    expect(await settled(win)).toBe("saved");
    const next = tab(win.indexedDB);
    next.localStorage.setItem(NOTEBOOKS_STORAGE_KEY, JSON.stringify([old]));
    await open(next);
    expect(loadAllNotebooks(next)[0].title).toEqual("Latest");
    renameNotebook(old.id, "Winner", win);
    await settled(win);
    renameNotebook(old.id, "Conflict", next);
    expect(await settled(next)).toBe("error");
    expect(loadAllNotebooks(next)[0].title).toBe("Conflict");
    const third = tab(win.indexedDB);
    await open(third);
    expect(loadAllNotebooks(third)[0].title).toBe("Winner");
  });
  it("preserves a corrupt migration source and only reports saved after a successful retry", async () => {
    const invalid = tab();
    invalid.localStorage.setItem(NOTEBOOKS_STORAGE_KEY, "[");
    await expect(open(invalid)).rejects.toThrow();
    expect(invalid.localStorage.getItem(NOTEBOOKS_STORAGE_KEY)).toEqual("[");
    const win = tab();
    await open(win);
    const lib = library(win)!;
    const book = createNotebook({}, win);
    await settled(win);
    syncNotebookPages(
      book.id,
      [{ ...book.pages[0], appState: { uncloneable: () => null } as any }],
      book.activePageId,
      win,
    );
    expect(await settled(win)).toBe("error");
    syncNotebookPages(book.id, book.pages, book.activePageId, win);
    flushLibrary(lib);
    expect(await settled(win)).toBe("saved");
  });
  it("keeps a previous committed copy and preserves pending work if the fallback quota is exhausted", async () => {
    const win = tab();
    await open(win);
    const book = createNotebook({ title: "First" }, win);
    await settled(win);
    renameNotebook(book.id, "Second", win);
    await settled(win);
    expect((await lastGoodCopy(win, book.id))?.title).toBe("First");
    const fallback = tab();
    Object.defineProperty(fallback, "indexedDB", { value: undefined });
    await open(fallback);
    const set = fallback.localStorage.setItem;
    fallback.localStorage.setItem = () => {
      throw Error("quota");
    };
    createNotebook({ title: "Unsaved" }, fallback);
    expect(await settled(fallback)).toBe("error");
    fallback.localStorage.setItem = set;
    flushLibrary(library(fallback)!);
    expect(await settled(fallback)).toBe("saved");
    expect(fallback.localStorage.getItem(NOTEBOOKS_STORAGE_KEY)).toContain(
      "Unsaved",
    );
  });
  it("round trips a multi-page library with trace, files, preferences and revision metadata", async () => {
    const win = tab();
    await open(win);
    const book = createNotebook({}, win);
    const page = book.pages[0];
    const dsa = new DsaStateEngine(book.id, page.id);
    dsa.createArray({ id: "nums", values: [1, 3] });
    page.dsaState = dsa.getSnapshot();
    const trace = new LearningSessionEngine();
    trace.createSession({ title: "Walkthrough" });
    trace.addStep({
      title: "Start",
      explanation: "Compare the first two",
      snapshot: page.dsaState,
    });
    page.learningSession = trace.getState();
    page.files = {
      icon: { id: "icon", dataURL: "data:image/png;base64,YQ==" },
    } as any;
    const problem = createNotebookBlock("problem");
    if (problem.kind !== "problem") throw Error();
    problem.status = "mastered";
    problem.bookmarked = true;
    problem.title = "Largest";
    const code = createNotebookBlock("code", { language: "java" });
    expect(code).toMatchObject({ language: "java", title: "Solution.java" });
    page.notebookBlocks = [
      code,
      problem,
      createNotebookBlock("checklist"),
      createNotebookBlock("checkpoint"),
    ];
    book.pages.push({ ...page, id: "another", notebookBlocks: [] });
    book.preferences = {
      ...defaultPreferences,
      preferredLanguage: "java",
      reducedMotion: true,
    };
    const raw = backup(book);
    expect(readBackup(raw)).toEqual(JSON.parse(JSON.stringify(book)));
    expect(() =>
      importCopy(raw.replace('"mastered"', '"invalid"'), win),
    ).toThrow();
    expect(loadAllNotebooks(win)).toHaveLength(1);
    const copy = importCopy(raw, win);
    expect(copy.id).not.toBe(book.id);
    expect(loadAllNotebooks(win)).toHaveLength(2);
    expect(
      copy.pages[0].learningSession?.steps[0].currentSnapshot.notebookId,
    ).toBe(copy.id);
    expect(copy.preferences).toEqual(book.preferences);
    expect(searchNotebookAcrossPages(copy.pages, "", "bookmarks")).toHaveLength(
      1,
    );
    expect(
      searchNotebookAcrossPages(copy.pages, "largest", "problems"),
    ).toHaveLength(1);
    const notes = studyMarkdown(copy);
    expect(notes).toContain("Compare the first two");
    expect(notes).toContain("- [ ]");
    expect(notes.indexOf("Largest")).toBeLessThan(
      notes.indexOf("Solution.java"),
    );
    await settled(win);
  });
});

it("masks approaches on revisit without changing the original problem or general notes", () => {
  const problem = createNotebookBlock("problem");
  const approach = createNotebookBlock("section");
  const notes = { ...createNotebookBlock("section"), title: "Questions" };
  const blocks = [problem, approach, notes];
  const masked = maskApproaches(blocks);
  expect(masked[0]).toBe(problem);
  expect(masked[1]).toMatchObject({ solutionHidden: true });
  expect(masked[2]).toBe(notes);
  expect(maskApproaches(masked)).toBe(masked);
  expect(approach).not.toHaveProperty("solutionHidden");
});
