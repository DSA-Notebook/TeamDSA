import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";
import React from "react";
import {
  render,
  screen,
  act,
  cleanup,
} from "@testing-library/react";
import { HookTestComponent, dummySession } from "./challenger-m3-lifecycle-stress.test-helpers";

import type { ISessionWsClient } from "../../codenora-app/src/components/whiteboard/types";
import type { ClassroomMode } from "../../server/types/ws";

describe("Empirical Challenger M3: Teacher Studio Lifecycle & State Stress", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  // ============================================================================
  // Suite 1: TeacherStudio State Transitions Under Rapid Mode Switching
  // ============================================================================
  describe("1. Rapid Mode Transitions (Lecture -> Collaborative -> Independent -> Review)", () => {
    it("completes 20 rapid sequential mode transitions maintaining UI and WS synchronization", async () => {
      const modeSequence: ClassroomMode[] = [
        "lecture",
        "collaborative",
        "independent",
        "review",
        "lecture",
        "independent",
        "collaborative",
        "review",
        "lecture",
        "collaborative",
        "independent",
        "review",
        "collaborative",
        "lecture",
        "review",
        "independent",
        "lecture",
        "collaborative",
        "independent",
        "review",
      ];

      const wsModeChanges: ClassroomMode[] = [];
      const mockWsClient: Partial<ISessionWsClient> = {
        changeMode: vi.fn((m: ClassroomMode) => {
          wsModeChanges.push(m);
        }),
      };

      const restModeCalls: string[] = [];
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any, opts: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/mode")) {
          const body = JSON.parse(opts?.body || "{}");
          restModeCalls.push(body.mode);
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: { ...dummySession, mode: body.mode },
            }),
          } as Response;
        }
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HookTestComponent
          options={{
            sessionId: dummySession.id,
            initialSession: dummySession,
            wsClient: mockWsClient as ISessionWsClient,
          }}
          onHookReady={(api) => {
            hookState = api;
          }}
        />,
      );

      expect(screen.getByTestId("hook-mode").textContent).toBe("lecture");

      // Execute 20 rapid mode transitions sequentially
      for (const targetMode of modeSequence) {
        await act(async () => {
          await hookState.changeMode(targetMode);
        });
        expect(hookState.classroomMode).toBe(targetMode);
        expect(hookState.session.mode).toBe(targetMode);
      }

      // Verify that all 20 transitions were broadcast via WebSocket
      expect(wsModeChanges).toEqual(modeSequence);
      expect(wsModeChanges.length).toBe(20);

      // Verify that REST calls were dispatched for all 20
      expect(restModeCalls).toEqual(modeSequence);
      expect(screen.getByTestId("hook-mode").textContent).toBe("review");
    });

    it("survives concurrent burst of mode switch commands without unhandled rejections", async () => {
      const mockWsClient: Partial<ISessionWsClient> = {
        changeMode: vi.fn(),
      };

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any, opts: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/mode")) {
          const body = JSON.parse(opts?.body || "{}");
          // Add artificial jitter/delay to simulate concurrent network responses
          await new Promise((res) => setTimeout(res, 5));
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: { ...dummySession, mode: body.mode },
            }),
          } as Response;
        }
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HookTestComponent
          options={{
            sessionId: dummySession.id,
            initialSession: dummySession,
            wsClient: mockWsClient as ISessionWsClient,
          }}
          onHookReady={(api) => {
            hookState = api;
          }}
        />,
      );

      // Fire 4 mode changes in parallel
      await act(async () => {
        await Promise.all([
          hookState.changeMode("collaborative"),
          hookState.changeMode("independent"),
          hookState.changeMode("review"),
          hookState.changeMode("lecture"),
        ]);
      });

      // Assert state settled to a valid ClassroomMode
      const validModes: ClassroomMode[] = ["lecture", "collaborative", "independent", "review"];
      expect(validModes).toContain(hookState.classroomMode);
      expect(validModes).toContain(hookState.session.mode);
      expect(mockWsClient.changeMode).toHaveBeenCalledTimes(4);
    });

    it("recovers gracefully and dispatches error toast when mode change persistence fails", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/mode")) {
          return {
            ok: false,
            status: 500,
            statusText: "Internal Server Error",
            json: async () => ({
              success: false,
              error: { message: "Database lock timeout", code: "DB_LOCKED" },
            }),
          } as Response;
        }
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HookTestComponent
          options={{
            sessionId: dummySession.id,
            initialSession: dummySession,
          }}
          onHookReady={(api) => {
            hookState = api;
          }}
        />,
      );

      await act(async () => {
        await hookState.changeMode("collaborative");
      });

      // Verify that error toast was queued
      expect(hookState.toasts.length).toBeGreaterThanOrEqual(1);
      const errorToast = hookState.toasts.find((t: any) => t.type === "error");
      expect(errorToast).toBeTruthy();
      expect(errorToast.message).toContain("Database lock timeout");
    });
  });

  // ============================================================================
  // Suite 2: Pause All & Resume Rapid Fluttering & Race Conditions
  // ============================================================================
  describe("2. Pause All & Resume Rapid Fluttering", () => {
    it("handles 30 rapid alternating pause/resume toggles without state desync", async () => {
      const pauseBroadcasts: boolean[] = [];
      const mockWsClient: Partial<ISessionWsClient> = {
        pauseSession: vi.fn((p: boolean) => {
          pauseBroadcasts.push(p);
        }),
      };

      const restActions: string[] = [];
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/pause")) {
          restActions.push("PAUSE");
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: { ...dummySession, isPaused: true } }),
          } as Response;
        }
        if (urlStr.includes("/resume")) {
          restActions.push("RESUME");
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: { ...dummySession, isPaused: false } }),
          } as Response;
        }
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HookTestComponent
          options={{
            sessionId: dummySession.id,
            initialSession: { ...dummySession, isPaused: false },
            wsClient: mockWsClient as ISessionWsClient,
          }}
          onHookReady={(api) => {
            hookState = api;
          }}
        />,
      );

      expect(hookState.isPaused).toBe(false);

      // Perform 30 rapid toggles sequentially
      for (let i = 0; i < 30; i++) {
        const expectedNext = (i % 2 === 0); // i=0: true, i=1: false, etc.
        await act(async () => {
          await hookState.togglePause();
        });
        expect(hookState.isPaused).toBe(expectedNext);
        expect(hookState.session.isPaused).toBe(expectedNext);
      }

      // Verify WebSocket broadcasts alternated exactly 30 times
      expect(pauseBroadcasts.length).toBe(30);
      for (let i = 0; i < 30; i++) {
        expect(pauseBroadcasts[i]).toBe(i % 2 === 0);
      }

      // Verify REST actions alternated: PAUSE, RESUME, PAUSE, RESUME...
      expect(restActions.length).toBe(30);
      for (let i = 0; i < 30; i++) {
        expect(restActions[i]).toBe(i % 2 === 0 ? "PAUSE" : "RESUME");
      }

      // Final state after 30 toggles (even number) must be original: false (unpaused)
      expect(hookState.isPaused).toBe(false);
      expect(screen.getByTestId("hook-paused").textContent).toBe("RUNNING");
    });

    it("survives concurrent flutter burst with in-flight asynchronous latency", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        // Inject latency
        await new Promise((res) => setTimeout(res, 8));
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        const isPause = urlStr.includes("/pause");
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { ...dummySession, isPaused: isPause },
          }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HookTestComponent
          options={{
            sessionId: dummySession.id,
            initialSession: { ...dummySession, isPaused: false },
          }}
          onHookReady={(api) => {
            hookState = api;
          }}
        />,
      );

      // Trigger 5 concurrent toggles in a tight burst
      await act(async () => {
        await Promise.all([
          hookState.togglePause(),
          hookState.togglePause(),
          hookState.togglePause(),
          hookState.togglePause(),
          hookState.togglePause(),
        ]);
      });

      // The isPaused flag must remain a clean strict boolean, never undefined, null, or NaN
      expect(typeof hookState.isPaused).toBe("boolean");
      expect(typeof hookState.session.isPaused).toBe("boolean");
      expect(hookState.isPaused).toBe(hookState.session.isPaused);
    });

    it("dispatches error toast and does not crash when pause REST endpoint fails", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/pause") || urlStr.includes("/resume")) {
          return {
            ok: false,
            status: 503,
            statusText: "Service Unavailable",
            json: async () => ({
              success: false,
              error: { message: "Classroom sync engine temporarily down" },
            }),
          } as Response;
        }
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      let hookState: any = null;
      render(
        <HookTestComponent
          options={{
            sessionId: dummySession.id,
            initialSession: { ...dummySession, isPaused: false },
          }}
          onHookReady={(api) => {
            hookState = api;
          }}
        />,
      );

      await act(async () => {
        await hookState.togglePause();
      });

      expect(hookState.toasts.length).toBeGreaterThanOrEqual(1);
      const errorToast = hookState.toasts.find((t: any) => t.type === "error");
      expect(errorToast).toBeTruthy();
      expect(errorToast.message).toContain("Classroom sync engine temporarily down");
    });
  });
});
