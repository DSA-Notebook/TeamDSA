import { CaptureUpdateAction, getSceneVersion } from "@excalidraw/excalidraw";
import { APP_NAME, resolvablePromise } from "@excalidraw/common";
import { isImageElement, newElementWith } from "@excalidraw/element";
import { t } from "@excalidraw/excalidraw/i18n";

import type {
  ReconciledExcalidrawElement,
  RemoteExcalidrawElement,
} from "@excalidraw/excalidraw/data/reconcile";
import type { ImportedDataState } from "@excalidraw/excalidraw/data/types";
import type { OrderedExcalidrawElement } from "@excalidraw/element/types";
import type {
  Collaborator,
  ExcalidrawImperativeAPI,
  SocketId,
  UserToFollow,
} from "@excalidraw/excalidraw/types";

import { INITIAL_SCENE_UPDATE_TIMEOUT, WS_EVENTS } from "../app_constants";
import {
  generateCollaborationLinkData,
  getCollaborationLink,
  getSyncableElements,
} from "../data";
import { LocalData } from "../data/LocalData";
import { loadFromFirebase } from "../data/firebase";
import { resetBrowserStateVersions } from "../data/tabSync";

import {
  decryptCollabPayload,
  handleCollabBroadcastMessage,
} from "./collabSceneSync";

import type { SyncableExcalidrawElement } from "../data";
import type Portal from "./Portal";

export const initializeCollabRoom = async (params: {
  fetchScene: boolean;
  roomLinkData?: { roomId: string; roomKey: string } | null;
  portal: Portal;
  excalidrawAPI: ExcalidrawImperativeAPI;
  socketInitializationTimer?: number;
  fallbackInitializationHandler: null | (() => any);
  setLastBroadcastedOrReceivedSceneVersion: (version: number) => void;
}) => {
  clearTimeout(params.socketInitializationTimer!);
  if (params.portal.socket && params.fallbackInitializationHandler) {
    params.portal.socket.off(
      "connect_error",
      params.fallbackInitializationHandler,
    );
  }
  if (params.fetchScene && params.roomLinkData && params.portal.socket) {
    params.excalidrawAPI.resetScene();

    try {
      const elements = await loadFromFirebase(
        params.roomLinkData.roomId,
        params.roomLinkData.roomKey,
        params.portal.socket,
      );
      if (elements) {
        params.setLastBroadcastedOrReceivedSceneVersion(
          getSceneVersion(elements),
        );

        return {
          elements,
          scrollToContent: true,
        };
      }
    } catch (error: any) {
      // log the error and move on. other peers will sync us the scene.
      console.error(error);
    } finally {
      params.portal.socketInitialized = true;
    }
  } else {
    params.portal.socketInitialized = true;
  }
  return null;
};

export const stopCollabRoom = (params: {
  keepRemoteState: boolean;
  portal: Portal;
  excalidrawAPI: ExcalidrawImperativeAPI;
  fallbackInitializationHandler: null | (() => any);
  cancelQueuedWork: () => void;
  resetErrorIndicator: (resetDialogNotifiedErrors?: boolean) => void;
  saveCollabRoomToFirebase: (
    syncableElements: readonly SyncableExcalidrawElement[],
  ) => Promise<void>;
  destroySocketClient: (opts?: { isUnload: boolean }) => void;
}) => {
  params.cancelQueuedWork();
  params.resetErrorIndicator(true);

  params.saveCollabRoomToFirebase(
    getSyncableElements(
      params.excalidrawAPI.getSceneElementsIncludingDeleted(),
    ),
  );

  if (params.portal.socket && params.fallbackInitializationHandler) {
    params.portal.socket.off(
      "connect_error",
      params.fallbackInitializationHandler,
    );
  }

  if (!params.keepRemoteState) {
    LocalData.fileStorage.reset();
    params.destroySocketClient();
  } else if (window.confirm(t("alerts.collabStopOverridePrompt"))) {
    // hack to ensure that we prefer we disregard any new browser state
    // that could have been saved in other tabs while we were collaborating
    resetBrowserStateVersions();

    window.history.pushState({}, APP_NAME, window.location.origin);
    params.destroySocketClient();

    LocalData.fileStorage.reset();

    const elements = params.excalidrawAPI
      .getSceneElementsIncludingDeleted()
      .map((element) => {
        if (isImageElement(element) && element.status === "saved") {
          return newElementWith(element, { status: "pending" });
        }
        return element;
      });

    params.excalidrawAPI.updateScene({
      elements,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  }
};

export const startCollabRoom = async (params: {
  existingRoomLinkData: null | { roomId: string; roomKey: string };
  username: string;
  setUsername: (username: string) => void;
  portal: Portal;
  excalidrawAPI: ExcalidrawImperativeAPI;
  setIsCollaborating: (isCollaborating: boolean) => void;
  setFallbackInitializationHandler: (handler: null | (() => any)) => void;
  setSocketInitializationTimer: (timer: number) => void;
  setErrorDialog: (errorMessage: string | null) => void;
  saveCollabRoomToFirebase: (
    syncableElements: readonly SyncableExcalidrawElement[],
  ) => Promise<void>;
  initializeRoom: (
    opts:
      | {
          fetchScene: true;
          roomLinkData: { roomId: string; roomKey: string } | null;
        }
      | { fetchScene: false; roomLinkData?: null },
  ) => Promise<any>;
  reconcileElementsFn: (
    remoteElements: readonly RemoteExcalidrawElement[],
  ) => ReconciledExcalidrawElement[];
  handleRemoteSceneUpdate: (elements: ReconciledExcalidrawElement[]) => void;
  updateCollaborator: (socketId: SocketId, updates: Partial<Collaborator>) => void;
  getUserToFollow: () => UserToFollow | null;
  getFollowedBy: () => Set<SocketId>;
  setFollowedBy: (followedBy: Set<SocketId>) => void;
  relayVisibleSceneBounds: (props?: { force: boolean }) => void;
  initializeIdleDetector: () => void;
  setActiveRoomLink: (link: string | null) => void;
}) => {
  if (!params.username) {
    import("@excalidraw/random-username").then(({ getRandomUsername }) => {
      const username = getRandomUsername();
      params.setUsername(username);
    });
  }

  if (params.portal.socket) {
    return null;
  }

  let roomId;
  let roomKey;

  if (params.existingRoomLinkData) {
    ({ roomId, roomKey } = params.existingRoomLinkData);
  } else {
    ({ roomId, roomKey } = await generateCollaborationLinkData());
    window.history.pushState(
      {},
      APP_NAME,
      getCollaborationLink({ roomId, roomKey }),
    );
  }

  // TODO: `ImportedDataState` type here seems abused
  const scenePromise = resolvablePromise<
    | (ImportedDataState & { elements: readonly OrderedExcalidrawElement[] })
    | null
  >();

  params.setIsCollaborating(true);
  LocalData.pauseSave("collaboration");

  const { default: socketIOClient } = await import(
    /* webpackChunkName: "socketIoClient" */ "socket.io-client"
  );

  const fallbackInitializationHandler = () => {
    params
      .initializeRoom({
        roomLinkData: params.existingRoomLinkData,
        fetchScene: true,
      })
      .then((scene) => {
        scenePromise.resolve(scene);
      });
  };
  params.setFallbackInitializationHandler(fallbackInitializationHandler);

  try {
    params.portal.socket = params.portal.open(
      socketIOClient(import.meta.env.VITE_APP_WS_SERVER_URL, {
        transports: ["websocket", "polling"],
      }),
      roomId,
      roomKey,
    );

    params.portal.socket.once("connect_error", fallbackInitializationHandler);
  } catch (error: any) {
    console.error(error);
    params.setErrorDialog(error.message);
    return null;
  }

  if (params.existingRoomLinkData) {
    // when joining existing room, don't merge it with current scene data
    params.excalidrawAPI.resetScene();
  } else {
    const elements = params.excalidrawAPI.getSceneElements().map((element) => {
      if (isImageElement(element) && element.status === "saved") {
        return newElementWith(element, { status: "pending" });
      }
      return element;
    });
    // remove deleted elements from elements array to ensure we don't
    // expose potentially sensitive user data in case user manually deletes
    // existing elements (or clears scene), which would otherwise be persisted
    // to database even if deleted before creating the room.
    params.excalidrawAPI.updateScene({
      elements,
      captureUpdate: CaptureUpdateAction.NEVER,
    });

    params.saveCollabRoomToFirebase(getSyncableElements(elements));
  }

  // fallback in case you're not alone in the room but still don't receive
  // initial SCENE_INIT message
  params.setSocketInitializationTimer(
    window.setTimeout(
      fallbackInitializationHandler,
      INITIAL_SCENE_UPDATE_TIMEOUT,
    ),
  );

  // All socket listeners are moving to Portal
  params.portal.socket.on(
    "client-broadcast",
    async (encryptedData: ArrayBuffer, iv: Uint8Array<ArrayBuffer>) => {
      if (!params.portal.roomKey) {
        return;
      }

      const decryptedData = await decryptCollabPayload(
        iv,
        encryptedData,
        params.portal.roomKey,
      );

      handleCollabBroadcastMessage({
        decryptedData,
        portal: params.portal,
        excalidrawAPI: params.excalidrawAPI,
        followedBy: params.getFollowedBy(),
        getUserToFollow: params.getUserToFollow,
        initializeRoom: params.initializeRoom,
        reconcileElementsFn: params.reconcileElementsFn,
        handleRemoteSceneUpdate: params.handleRemoteSceneUpdate,
        resolveScenePromise: scenePromise.resolve,
        updateCollaborator: params.updateCollaborator,
      });
    },
  );

  params.portal.socket.on("first-in-room", async () => {
    if (params.portal.socket) {
      params.portal.socket.off("first-in-room");
    }
    const sceneData = await params.initializeRoom({
      fetchScene: true,
      roomLinkData: params.existingRoomLinkData,
    });
    scenePromise.resolve(sceneData);
  });

  params.portal.socket.on(
    WS_EVENTS.USER_FOLLOW_ROOM_CHANGE,
    (followedBy: SocketId[]) => {
      params.setFollowedBy(new Set(followedBy));

      params.relayVisibleSceneBounds({ force: true });
    },
  );

  params.initializeIdleDetector();

  params.setActiveRoomLink(window.location.href);

  return scenePromise;
};
