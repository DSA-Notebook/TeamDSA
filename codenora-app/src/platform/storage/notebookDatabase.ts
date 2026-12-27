import type { NotebookRecord } from "./notebookStore";

export type SaveStatus = "syncing" | "saved" | "error";
type Library = {
  db?: IDBDatabase;
  fallback?: { win: Window; key: string };
  books: NotebookRecord[];
  revisions: Map<string, number>;
  pending: Set<string>;
  writing: boolean;
  status: SaveStatus;
  listeners: Set<() => void>;
};
const libraries = new WeakMap<Window, Library>();
const opening = new WeakMap<Window, Promise<void>>();
export function library(win?: Window | null) {
  return win ? libraries.get(win) : undefined;
}

export function openLibrary(win: Window, key: string) {
  const current = opening.get(win);
  if (current) return current;
  const task = new Promise<void>((resolve, reject) => {
    function fallback() {
      try {
        const books = JSON.parse(win.localStorage.getItem(key) ?? "[]");
        if (
          !Array.isArray(books) ||
          books.some((b) => !b?.id || !Array.isArray(b.pages))
        )
          throw Error("Invalid legacy notebooks");
        libraries.set(win, {
          fallback: { win, key },
          books,
          revisions: new Map(),
          pending: new Set(),
          writing: false,
          status: "saved",
          listeners: new Set(),
        });
        resolve();
      } catch (error) {
        reject(error);
      }
    }
    let request: IDBOpenDBRequest;
    try {
      request = win.indexedDB.open("dsa_notebook_db", 1);
    } catch {
      fallback();
      return;
    }
    request.onupgradeneeded = () => {
      request.result.createObjectStore("books", { keyPath: "id" });
      request.result.createObjectStore("metadata");
    };
    request.onerror = fallback;
    request.onblocked = () =>
      reject(new Error("Close other notebook tabs and reload."));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      const tx = db.transaction(["books", "metadata"], "readwrite");
      const store = tx.objectStore("books");
      const meta = tx.objectStore("metadata");
      const migrated = meta.get("migrated");
      const revisions = new Map<string, number>();
      let books: NotebookRecord[] = [];
      let legacy: string | null = null;
      tx.onabort = () => {
        db.close();
        reject(tx.error || new Error("Notebook migration failed"));
      };
      migrated.onsuccess = () => {
        try {
          if (!migrated.result) {
            legacy = win.localStorage.getItem(key);
            const parsed = JSON.parse(legacy ?? "[]");
            if (!Array.isArray(parsed))
              throw new Error("Invalid notebook library");
            for (const book of parsed) {
              if (!book?.id || !Array.isArray(book.pages))
                throw new Error("Invalid notebook");
              store.add({ id: book.id, revision: 1, book });
            }
            meta.put(true, "migrated");
          }
          const all = store.getAll();
          all.onsuccess = () => {
            for (const row of all.result) {
              revisions.set(row.id, row.revision);
              books.push(row.book);
            }
          };
        } catch {
          tx.abort();
        }
      };
      tx.oncomplete = () => {
        libraries.set(win, {
          db,
          books,
          revisions,
          pending: new Set(),
          writing: false,
          status: "saved",
          listeners: new Set(),
        });
        // Never remove the migration source before the transaction commits.
        try {
          if (legacy && win.localStorage.getItem(key) === legacy) {
            win.localStorage.removeItem(key);
            for (const book of books) {
              const oldKey = "smart_zero_whiteboard_pages_" + book.id;
              if (
                win.localStorage.getItem(oldKey) === JSON.stringify(book.pages)
              )
                win.localStorage.removeItem(oldKey);
            }
          }
        } catch {
          /* A retained legacy copy is harmless. */
        }
        resolve();
      };
    };
  });
  opening.set(win, task);
  return task;
}

function notify(lib: Library, status: SaveStatus) {
  if (lib.status === status) return;
  lib.status = status;
  lib.listeners.forEach((fn) => fn());
}

// Coalesce edits while an earlier transaction commits. Revisions prevent a stale
// second tab from silently replacing the first tab's more recent notebook.
export function flushLibrary(lib: Library) {
  if (lib.writing || !lib.pending.size) return;
  lib.writing = true;
  notify(lib, "syncing");
  const ids = [...lib.pending];
  const books = lib.books;
  lib.pending.clear();
  const failed = () => {
    ids.forEach((id) => lib.pending.add(id));
    lib.writing = false;
    notify(lib, "error");
  };
  try {
    if (lib.fallback) {
      const { win, key } = lib.fallback;
      win.localStorage.setItem(key, JSON.stringify(books));
      lib.writing = false;
      notify(lib, "saved");
      return;
    }
    const tx = lib.db!.transaction(["books", "metadata"], "readwrite");
    const store = tx.objectStore("books");
    tx.onabort = failed;
    tx.oncomplete = () => {
      ids.forEach((id) => {
        if (books.some((book) => book.id === id))
          lib.revisions.set(id, (lib.revisions.get(id) ?? 0) + 1);
        else lib.revisions.delete(id);
      });
      lib.writing = false;
      if (lib.pending.size) flushLibrary(lib);
      else notify(lib, "saved");
    };
    for (const id of ids) {
      const read = store.get(id);
      read.onsuccess = () => {
        const revision = lib.revisions.get(id) ?? 0;
        if ((read.result?.revision ?? 0) !== revision) {
          tx.abort();
          return;
        }
        const book = books.find((b) => b.id === id);
        try {
          const metadata = tx.objectStore("metadata");
          if (book) {
            // Retain only one prior committed version, in the same transaction.
            if (read.result) metadata.put(read.result.book, "previous:" + id);
            store.put({ id, revision: revision + 1, book });
          } else {
            metadata.delete("previous:" + id);
            store.delete(id);
          }
        } catch {
          tx.abort();
        }
      };
    }
  } catch {
    failed();
  }
}

export function stageLibrary(lib: Library, books: NotebookRecord[]) {
  const previous = new Map(lib.books.map((b) => [b.id, b]));
  for (const book of books) {
    if (previous.get(book.id) !== book) lib.pending.add(book.id);
    previous.delete(book.id);
  }
  previous.forEach((_, id) => lib.pending.add(id));
  lib.books = [...books];
  if (lib.status !== "error") flushLibrary(lib);
}

export function lastGoodCopy(
  win: Window,
  id: string,
): Promise<NotebookRecord | undefined> {
  return new Promise((resolve, reject) => {
    const db = library(win)?.db;
    if (!db) return resolve(undefined);
    const request = db
      .transaction("metadata")
      .objectStore("metadata")
      .get("previous:" + id);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
