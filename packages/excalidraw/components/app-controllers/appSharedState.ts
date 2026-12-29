import type { ValueOf } from "@excalidraw/common/utility-types";
import type { YOUTUBE_STATES } from "@excalidraw/common";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import type { ScrollBars } from "../../scene/types";
import type { Gesture } from "../../types";

export const YOUTUBE_VIDEO_STATES = new Map<
  ExcalidrawElement["id"],
  ValueOf<typeof YOUTUBE_STATES>
>();

export const MAX_EMBEDDABLE_VIEWPORT_SCALE = 4;

export const gesture: Gesture = {
  pointers: new Map(),
  lastCenter: null,
  initialDistance: null,
  initialScale: null,
};

export const appSharedState: {
  didTapTwice: boolean;
  tappedTwiceTimer: number;
  firstTapPosition: { x: number; y: number } | null;
  isHoldingSpace: boolean;
  isPanning: boolean;
  isDraggingScrollBar: boolean;
  currentScrollBars: ScrollBars;
  touchTimeout: number;
  invalidateContextMenu: boolean;
  YOUTUBE_VIDEO_STATES: typeof YOUTUBE_VIDEO_STATES;
  MAX_EMBEDDABLE_VIEWPORT_SCALE: number;
  IS_PLAIN_PASTE: boolean;
  IS_PLAIN_PASTE_TIMER: number;
  PLAIN_PASTE_TOAST_SHOWN: boolean;
  lastPointerUp: (() => void) | null;
  gesture: Gesture;
} = {
  didTapTwice: false,
  tappedTwiceTimer: 0,
  firstTapPosition: null,
  isHoldingSpace: false,
  isPanning: false,
  isDraggingScrollBar: false,
  currentScrollBars: { horizontal: null, vertical: null },
  touchTimeout: 0,
  invalidateContextMenu: false,
  YOUTUBE_VIDEO_STATES,
  MAX_EMBEDDABLE_VIEWPORT_SCALE,
  IS_PLAIN_PASTE: false,
  IS_PLAIN_PASTE_TIMER: 0,
  PLAIN_PASTE_TOAST_SHOWN: false,
  lastPointerUp: null,
  gesture,
};

export function resetTapTwice() {
  appSharedState.didTapTwice = false;
  appSharedState.tappedTwiceTimer = 0;
  appSharedState.firstTapPosition = null;
}
