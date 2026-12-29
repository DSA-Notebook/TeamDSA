import { cloneJSON } from "@excalidraw/common";
import { isInitializedImageElement } from "@excalidraw/element";
import { AbortError } from "@excalidraw/excalidraw/errors";
import { t } from "@excalidraw/excalidraw/i18n";

import type {
  ReconciledExcalidrawElement,
  RemoteExcalidrawElement,
} from "@excalidraw/excalidraw/data/reconcile";
import type {
  ExcalidrawElement,
  FileId,
  InitializedExcalidrawImageElement,
} from "@excalidraw/element/types";
import type {
  BinaryFileData,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import {
  FILE_UPLOAD_MAX_BYTES,
  FIREBASE_STORAGE_PREFIXES,
} from "../app_constants";
import { encodeFilesForUpload, FileManager } from "../data/FileManager";
import { FileStatusStore } from "../data/fileStatusStore";
import {
  loadFilesFromFirebase,
  saveFilesToFirebase,
  saveToFirebase,
} from "../data/firebase";

import type { SyncableExcalidrawElement } from "../data";
import type Portal from "./Portal";

export const createCollabFileManager = (portal: Portal): FileManager => {
  return new FileManager({
    onFileStatusChange: FileStatusStore.updateStatuses.bind(FileStatusStore),
    getFiles: async (fileIds) => {
      const { roomId, roomKey } = portal;
      if (!roomId || !roomKey) {
        throw new AbortError();
      }

      return loadFilesFromFirebase(`files/rooms/${roomId}`, roomKey, fileIds);
    },
    saveFiles: async ({ addedFiles }) => {
      const { roomId, roomKey } = portal;
      if (!roomId || !roomKey) {
        throw new AbortError();
      }

      const { savedFiles, erroredFiles } = await saveFilesToFirebase({
        prefix: `${FIREBASE_STORAGE_PREFIXES.collabFiles}/${roomId}`,
        files: await encodeFilesForUpload({
          files: addedFiles,
          encryptionKey: roomKey,
          maxBytes: FILE_UPLOAD_MAX_BYTES,
        }),
      });

      return {
        savedFiles: savedFiles.reduce(
          (acc: Map<FileId, BinaryFileData>, id) => {
            const fileData = addedFiles.get(id);
            if (fileData) {
              acc.set(id, fileData);
            }
            return acc;
          },
          new Map(),
        ),
        erroredFiles: erroredFiles.reduce(
          (acc: Map<FileId, BinaryFileData>, id) => {
            const fileData = addedFiles.get(id);
            if (fileData) {
              acc.set(id, fileData);
            }
            return acc;
          },
          new Map(),
        ),
      };
    },
  });
};

export const fetchCollabImageFiles = async (
  fileManager: FileManager,
  opts: {
    elements: readonly ExcalidrawElement[];
    /**
     * Indicates whether to fetch files that are errored or pending and older
     * than 10 seconds.
     *
     * Use this as a mechanism to fetch files which may be ok but for some
     * reason their status was not updated correctly.
     */
    forceFetchFiles?: boolean;
  },
) => {
  const unfetchedImages = opts.elements
    .filter((element) => {
      return (
        isInitializedImageElement(element) &&
        !fileManager.isFileTracked(element.fileId) &&
        !element.isDeleted &&
        (opts.forceFetchFiles
          ? element.status !== "pending" ||
            Date.now() - element.updated > 10000
          : element.status === "saved")
      );
    })
    .map((element) => (element as InitializedExcalidrawImageElement).fileId);

  return await fileManager.getFiles(unfetchedImages);
};

export const saveCollabRoom = async (params: {
  portal: Portal;
  syncableElements: readonly SyncableExcalidrawElement[];
  excalidrawAPI: ExcalidrawImperativeAPI;
  isCollaborating: () => boolean;
  dialogNotifiedErrors: Record<string, boolean>;
  resetErrorIndicator: () => void;
  reconcileElementsFn: (
    remoteElements: readonly RemoteExcalidrawElement[],
  ) => ReconciledExcalidrawElement[];
  handleRemoteSceneUpdate: (elements: ReconciledExcalidrawElement[]) => void;
  setErrorDialog: (errorMessage: string | null) => void;
  setErrorIndicator: (errorMessage: string | null) => void;
  markDialogNotifiedError: (errorMessage: string) => void;
}) => {
  const syncableElements = cloneJSON(params.syncableElements);
  try {
    const storedElements = await saveToFirebase(
      params.portal,
      syncableElements,
      params.excalidrawAPI.getAppState(),
    );

    params.resetErrorIndicator();

    if (params.isCollaborating() && storedElements) {
      params.handleRemoteSceneUpdate(
        params.reconcileElementsFn(storedElements),
      );
    }
  } catch (error: any) {
    const errorMessage = /is longer than.*?bytes/.test(error.message)
      ? t("errors.collabSaveFailed_sizeExceeded")
      : t("errors.collabSaveFailed");

    if (
      !params.dialogNotifiedErrors[errorMessage] ||
      !params.isCollaborating()
    ) {
      params.setErrorDialog(errorMessage);
      params.markDialogNotifiedError(errorMessage);
    }

    if (params.isCollaborating()) {
      params.setErrorIndicator(errorMessage);
    }

    console.error(error);
  }
};
