import {
  getSceneVersion,
  restoreElements,
  zoomToFitBounds,
  reconcileElements,
} from "@excalidraw/excalidraw";
import { assertNever, toBrandedType } from "@excalidraw/common";
import { decryptData } from "@excalidraw/excalidraw/data/encryption";
import { bumpElementVersions } from "@excalidraw/excalidraw/data/restore";
import { t } from "@excalidraw/excalidraw/i18n";

import type {
  ReconciledExcalidrawElement,
  RemoteExcalidrawElement,
} from "@excalidraw/excalidraw/data/reconcile";
import type { OrderedExcalidrawElement } from "@excalidraw/element/types";
import type {
  Collaborator,
  ExcalidrawImperativeAPI,
  SocketId,
  UserToFollow,
} from "@excalidraw/excalidraw/types";
import type { Mutable, ValueOf } from "@excalidraw/common/utility-types";

import { WS_SUBTYPES } from "../app_constants";

import type { SocketUpdateDataSource } from "../data";
import type Portal from "./Portal";

export const decryptCollabPayload = async (
  iv: Uint8Array<ArrayBuffer>,
  encryptedData: ArrayBuffer,
  decryptionKey: string,
): Promise<ValueOf<SocketUpdateDataSource>> => {
  try {
    const decrypted = await decryptData(iv, encryptedData, decryptionKey);

    const decodedData = new TextDecoder("utf-8").decode(
      new Uint8Array(decrypted),
    );
    return JSON.parse(decodedData);
  } catch (error) {
    window.alert(t("alerts.decryptFailed"));
    console.error(error);
    return {
      type: WS_SUBTYPES.INVALID_RESPONSE,
    };
  }
};

export const reconcileCollabElements = (params: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  existingElements: readonly OrderedExcalidrawElement[];
  remoteElements: readonly RemoteExcalidrawElement[];
  setLastBroadcastedOrReceivedSceneVersion: (version: number) => void;
}): ReconciledExcalidrawElement[] => {
  const appState = params.excalidrawAPI.getAppState();
  const existingElements = params.existingElements;

  // NOTE ideally we restore _after_ reconciliation but we can't do that
  // as we'd regenerate even elements such as appState.newElement which would
  // break the state
  const restoredRemoteElements = restoreElements(
    params.remoteElements,
    existingElements,
  );

  let reconciledElements = reconcileElements(
    existingElements,
    restoredRemoteElements,
    appState,
  );

  reconciledElements = bumpElementVersions(
    reconciledElements,
    existingElements,
  );

  // Avoid broadcasting to the rest of the collaborators the scene
  // we just received!
  // Note: this needs to be set before updating the scene as it
  // synchronously calls render.
  params.setLastBroadcastedOrReceivedSceneVersion(
    getSceneVersion(reconciledElements),
  );

  return reconciledElements;
};

export const handleCollabBroadcastMessage = (params: {
  decryptedData: ValueOf<SocketUpdateDataSource>;
  portal: Portal;
  excalidrawAPI: ExcalidrawImperativeAPI;
  followedBy: Set<SocketId>;
  getUserToFollow: () => UserToFollow | null;
  initializeRoom: (opts: { fetchScene: false; roomLinkData?: null }) => Promise<any>;
  reconcileElementsFn: (
    remoteElements: readonly RemoteExcalidrawElement[],
  ) => ReconciledExcalidrawElement[];
  handleRemoteSceneUpdate: (elements: ReconciledExcalidrawElement[]) => void;
  resolveScenePromise: (data: {
    elements: ReconciledExcalidrawElement[];
    scrollToContent: true;
  }) => void;
  updateCollaborator: (socketId: SocketId, updates: Partial<Collaborator>) => void;
}) => {
  const { decryptedData } = params;

  switch (decryptedData.type) {
    case WS_SUBTYPES.INVALID_RESPONSE:
      return;
    case WS_SUBTYPES.INIT: {
      if (!params.portal.socketInitialized) {
        params.initializeRoom({ fetchScene: false });
        const remoteElements = toBrandedType<
          readonly RemoteExcalidrawElement[]
        >(decryptedData.payload.elements);
        const reconciledElements = params.reconcileElementsFn(remoteElements);
        params.handleRemoteSceneUpdate(reconciledElements);
        // noop if already resolved via init from firebase
        params.resolveScenePromise({
          elements: reconciledElements,
          scrollToContent: true,
        });
      }
      break;
    }
    case WS_SUBTYPES.UPDATE:
      params.handleRemoteSceneUpdate(
        params.reconcileElementsFn(
          toBrandedType<readonly RemoteExcalidrawElement[]>(
            decryptedData.payload.elements,
          ),
        ),
      );
      break;
    case WS_SUBTYPES.MOUSE_LOCATION: {
      const { pointer, button, username, selectedElementIds } =
        decryptedData.payload;

      const socketId: SocketUpdateDataSource["MOUSE_LOCATION"]["payload"]["socketId"] =
        decryptedData.payload.socketId ||
        // @ts-ignore legacy, see #2094 (#2097)
        decryptedData.payload.socketID;

      params.updateCollaborator(socketId, {
        pointer,
        button,
        selectedElementIds,
        username,
      });

      break;
    }

    case WS_SUBTYPES.USER_VISIBLE_SCENE_BOUNDS: {
      const { sceneBounds, socketId } = decryptedData.payload;

      const userToFollow = params.getUserToFollow();

      // we're not following the user
      // (shouldn't happen, but could be late message or bug upstream)
      if (userToFollow?.socketId !== socketId) {
        console.warn(
          `receiving remote client's (from ${socketId}) viewport bounds even though we're not subscribed to it!`,
        );
        return;
      }

      // cross-follow case, ignore updates in this case
      if (params.followedBy.has(userToFollow.socketId)) {
        return;
      }

      const appState = params.excalidrawAPI.getAppState();

      params.excalidrawAPI.updateScene({
        appState: zoomToFitBounds({
          appState,
          bounds: sceneBounds,
          fit: "contain",
        }).appState,
      });

      break;
    }

    case WS_SUBTYPES.IDLE_STATUS: {
      const { userState, socketId, username } = decryptedData.payload;
      params.updateCollaborator(socketId, {
        userState,
        username,
      });
      break;
    }

    default: {
      assertNever(decryptedData, null);
    }
  }
};

export const computeNextCollaborators = (params: {
  sockets: SocketId[];
  currentSocketId?: string;
  localUsername: string;
  existingCollaborators: Map<SocketId, Collaborator>;
}): Map<SocketId, Collaborator> => {
  const collaborators = new Map<SocketId, Collaborator>();
  for (const socketId of params.sockets) {
    const isCurrentUser = socketId === params.currentSocketId;
    collaborators.set(
      socketId,
      Object.assign(
        // we never receive our own broadcasts, so we need to seed
        // our own collaborator entry with the local username
        isCurrentUser ? { username: params.localUsername } : {},
        params.existingCollaborators.get(socketId),
        { isCurrentUser },
      ),
    );
  }
  return collaborators;
};

export const computeUpdatedCollaboratorMap = (params: {
  socketId: SocketId;
  updates: Partial<Collaborator>;
  currentSocketId?: string;
  localUsername: string;
  existingCollaborators: Map<SocketId, Collaborator>;
}): Map<SocketId, Collaborator> => {
  const isCurrentUser = params.socketId === params.currentSocketId;
  const collaborators = new Map(params.existingCollaborators);
  const user: Mutable<Collaborator> = Object.assign(
    // we never receive our own broadcasts, so we need to seed
    // our own collaborator entry with the local username
    isCurrentUser ? { username: params.localUsername } : {},
    collaborators.get(params.socketId),
    params.updates,
    { isCurrentUser },
  );
  collaborators.set(params.socketId, user);
  return collaborators;
};
