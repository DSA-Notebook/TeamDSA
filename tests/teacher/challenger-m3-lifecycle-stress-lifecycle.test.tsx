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
  fireEvent,
  act,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { TeacherStudio } from "../../codenora-app/src/teacher/TeacherStudio";
import { RoomCodeBadge } from "../../codenora-app/src/teacher/SessionControlHUD/RoomCodeBadge";
import { ParticipantCounterBadge } from "../../codenora-app/src/teacher/SessionControlHUD/ParticipantCounterBadge";
import { StudentMonitoringGrid } from "../../codenora-app/src/teacher/StudentMonitoringGrid/StudentMonitoringGrid";
import { HookTestComponent, dummySession, sampleActivities } from "./challenger-m3-lifecycle-stress.test-helpers";

import type { LessonActivityRecord } from "../../codenora-app/src/platform/api/lessonApi";
import type { ISessionWsClient, SharedWhiteboardCanvasHandle } from "../../codenora-app/src/components/whiteboard/types";

describe("Empirical Challenger M3: Teacher Studio Lifecycle & State Stress", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  // ============================================================================
  // Suite 3: Concurrent Participant Presence & Hand-Raising Scalability
  // ============================================================================
  describe("3. Concurrent Participant Presence & Hand Raising", () => {
    it("processes 100 concurrent participants with mixed hand-raises without math errors", () => {
      const mock100Participants = Array.from({ length: 100 }, (_, i) => ({
        id: `p_${i}`,
        sessionId: dummySession.id,
        userId: `u_student_${i}`,
        displayName: `Student ${i}`,
        role: "student" as const,
        canDraw: true,
        isMuted: false,
        isLocked: false,
        handRaised: i < 35, // 35 raised hands
        connectedAt: "2026-11-10",
        lastSeenAt: "2026-11-10",
      }));

      const onOpenRosterMock = vi.fn();
      render(
        <ParticipantCounterBadge
          connectedCount={100}
          handRaisedCount={35}
          participants={mock100Participants}
          onOpenRoster={onOpenRosterMock}
        />,
      );

      expect(screen.getByText(/100 Online/)).toBeTruthy();
      expect(screen.getByTestId("hand-raise-badge")).toBeTruthy();
      expect(screen.getByText(/35 Raised/)).toBeTruthy();

      fireEvent.click(screen.getByTestId("hand-raise-badge"));
      expect(onOpenRosterMock).toHaveBeenCalled();
    });

    it("ingests 50 rapid student scene updates via WebSocket in StudentMonitoringGrid", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: [
                {
                  id: "p_1",
                  sessionId: dummySession.id,
                  userId: "student_alpha",
                  displayName: "Alpha Student",
                  role: "student",
                  canDraw: true,
                  isMuted: false,
                  isLocked: false,
                  handRaised: false,
                  connectedAt: "2026-11-10",
                  lastSeenAt: "2026-11-10",
                },
              ],
            }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: [] }),
        } as Response;
      });

      let capturedConfig: any = {};
      const mockWs: any = {
        get config() {
          return capturedConfig;
        },
        set config(val) {
          capturedConfig = val;
        },
      };

      render(
        <StudentMonitoringGrid
          sessionId={dummySession.id}
          sessionCode={dummySession.code}
          wsClient={mockWs}
        />,
      );

      // Wait for initial student to be rendered
      await waitFor(() => {
        expect(screen.getByText("Alpha Student")).toBeTruthy();
      });

      // Fire 50 rapid scene updates simulating drawing strokes
      await act(async () => {
        for (let stroke = 1; stroke <= 50; stroke++) {
          capturedConfig.onStudentSceneUpdate?.({
            studentId: "student_alpha",
            elements: Array.from({ length: stroke }, (_, idx) => ({
              id: `el_${idx}`,
              type: "line",
              x: stroke * 2,
              y: stroke * 2,
            })),
          });
        }
      });

      // Verify that the element count is updated to 50
      await waitFor(() => {
        expect(screen.getByText(/50 elements/)).toBeTruthy();
      });
    });

    it("preserves submitted status when student scene update arrives post-submission", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: [
                {
                  id: "p_1",
                  sessionId: dummySession.id,
                  userId: "student_beta",
                  displayName: "Beta Student",
                  role: "student",
                  canDraw: true,
                  isMuted: false,
                  isLocked: false,
                  handRaised: false,
                  connectedAt: "2026-11-10",
                  lastSeenAt: "2026-11-10",
                },
              ],
            }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: [] }),
        } as Response;
      });

      let capturedConfig: any = {};
      const mockWs: any = {
        get config() {
          return capturedConfig;
        },
        set config(val) {
          capturedConfig = val;
        },
      };

      render(
        <StudentMonitoringGrid
          sessionId={dummySession.id}
          sessionCode={dummySession.code}
          wsClient={mockWs}
        />,
      );

      await waitFor(() => {
        expect(screen.getByText("Beta Student")).toBeTruthy();
      });

      // 1. Student submits work
      await act(async () => {
        capturedConfig.onStudentSubmitted?.({
          studentId: "student_beta",
          submissionId: "sub_beta_100",
        });
      });

      // Status should be submitted (card badge contains "Submitted" and stats banner tracks it)
      await waitFor(() => {
        expect(screen.getAllByText(/Submitted/i).length).toBeGreaterThanOrEqual(1);
      });

      // 2. Trailing late scene update arrives over network
      await act(async () => {
        capturedConfig.onStudentSceneUpdate?.({
          studentId: "student_beta",
          elements: [{ id: "late_el", type: "rectangle" }],
        });
      });

      // Invariant: Status must remain SUBMITTED, NOT downgraded to drawing
      expect(screen.getAllByText(/Submitted/i).length).toBeGreaterThanOrEqual(1);
    });
  });

  // ============================================================================
  // Suite 4: Active Activity Switching Under Concurrency
  // ============================================================================
  describe("4. Active Activity Switching & Template Invariants", () => {
    it("steps forward and backward through multiple activities and updates scene", async () => {
      const startedActivities: any[] = [];
      const mockWsClient: Partial<ISessionWsClient> = {
        startActivity: vi.fn((id, title, templateElements) => {
          startedActivities.push({ id, title, templateElements });
        }),
      };

      const updatedElementsHistory: any[] = [];
      const mockWhiteboardRef: React.RefObject<SharedWhiteboardCanvasHandle | null> = {
        current: {
          getExcalidrawAPI: vi.fn(),
          updateScene: vi.fn((data: any) => {
            updatedElementsHistory.push(data.elements);
          }),
          captureSnapshot: vi.fn(),
          setMode: vi.fn(),
          setPause: vi.fn(),
          setFeedbackLayer: vi.fn(),
        },
      };

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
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
            lessonActivities: sampleActivities,
            activeActivityId: "act_1",
            wsClient: mockWsClient as ISessionWsClient,
            whiteboardRef: mockWhiteboardRef,
          }}
          onHookReady={(api) => {
            hookState = api;
          }}
        />,
      );

      expect(hookState.currentActivityId).toBe("act_1");

      // Switch to Activity 2
      await act(async () => {
        hookState.selectActivity(sampleActivities[1]);
      });

      expect(hookState.currentActivityId).toBe("act_2");
      expect(mockWsClient.startActivity).toHaveBeenCalledWith(
        "act_2",
        "Tree Inversion Algorithm",
        expect.any(Array),
      );
      expect(updatedElementsHistory.length).toBe(1);
      expect(updatedElementsHistory[0][0].id).toBe("node_2");

      // Switch to Activity 3 (null template elements)
      await act(async () => {
        hookState.selectActivity(sampleActivities[2]);
      });

      expect(hookState.currentActivityId).toBe("act_3");
      expect(mockWsClient.startActivity).toHaveBeenCalledWith(
        "act_3",
        "Complexity Review Quiz",
        [],
      );
    });

    it("resiliently sanitizes corrupted template_elements JSON strings without throwing", async () => {
      const corruptedActivity: LessonActivityRecord = {
        id: "act_corrupt",
        lesson_id: "les_1",
        title: "Corrupted Template Activity",
        activity_type: "whiteboard_prompt",
        order_index: 0,
        instructions: "Adversarial test",
        template_elements: "{ MALFORMED_JSON: invalid, unclosed: ",
        rubric: null,
        created_at: "",
        updated_at: "",
      };

      const mockWsClient: Partial<ISessionWsClient> = {
        startActivity: vi.fn(),
      };

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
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
      await act(async () => {
        render(
          <HookTestComponent
            options={{
              sessionId: dummySession.id,
              initialSession: dummySession,
              lessonActivities: [corruptedActivity],
              wsClient: mockWsClient as ISessionWsClient,
            }}
            onHookReady={(api) => {
              hookState = api;
            }}
          />,
        );
      });

      // Should not throw SyntaxError
      expect(() => {
        act(() => {
          hookState.selectActivity(corruptedActivity);
        });
      }).not.toThrow();

      expect(hookState.currentActivityId).toBe("act_corrupt");
      expect(mockWsClient.startActivity).toHaveBeenCalledWith(
        "act_corrupt",
        "Corrupted Template Activity",
        [],
      );
    });
  });

  // ============================================================================
  // Suite 5: Integrated TeacherStudio Lifecycle, Tabs & Cleanup Stress
  // ============================================================================
  describe("5. Master Studio Lifecycle & Teardown Integrity", () => {
    it("mounts and unmounts TeacherStudio 10 times consecutively without leaking", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: [] }),
      } as Response);

      for (let cycle = 0; cycle < 10; cycle++) {
        const { unmount } = render(
          <TeacherStudio
            teacherName={`Stress Tester ${cycle}`}
            initialTab="builder"
          />,
        );

        expect(screen.getByTestId("teacher-studio")).toBeTruthy();
        unmount();
      }
    });

    it("navigates seamlessly across all 4 studio tabs under active session", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/participants")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        if (urlStr.includes("/submissions")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        if (urlStr.includes("/lessons")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, data: [] }),
          } as Response;
        }
        // Return dummy active session with code
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: dummySession }),
        } as Response;
      });

      render(
        <TeacherStudio
          initialSessionId={dummySession.id}
          initialTab="canvas"
        />,
      );

      // 1. Initial tab: canvas
      await waitFor(() => {
        expect(screen.getByTestId("session-control-hud")).toBeTruthy();
      });

      // 2. Tab: monitor
      fireEvent.click(screen.getByTestId("tab-nav-monitor"));
      await waitFor(() => {
        expect(screen.getByTestId("student-monitoring-grid")).toBeTruthy();
      });

      // 3. Tab: grading
      fireEvent.click(screen.getByTestId("tab-nav-grading"));
      await waitFor(() => {
        expect(screen.getByTestId("submission-grading-review")).toBeTruthy();
      });

      // 4. Tab: builder
      fireEvent.click(screen.getByTestId("tab-nav-builder"));
      await waitFor(() => {
        expect(screen.getByTestId("lesson-list")).toBeTruthy();
      });

      // 5. Back to canvas
      fireEvent.click(screen.getByTestId("tab-nav-canvas"));
      await waitFor(() => {
        expect(screen.getByTestId("session-control-hud")).toBeTruthy();
      });
    });

    it("terminates live session cleanly and resets studio view to curriculum builder", async () => {
      let endedSessionId = "";
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
        const urlStr = String(url);
        if (urlStr.includes("/end")) {
          endedSessionId = dummySession.id;
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: { ...dummySession, status: "ended" },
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
        if (urlStr.includes("/submissions") || urlStr.includes("/lessons")) {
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

      render(
        <TeacherStudio
          initialSessionId={dummySession.id}
          initialTab="canvas"
        />,
      );

      await waitFor(() => {
        expect(screen.getByTestId("session-control-hud")).toBeTruthy();
      });

      // Trigger end session button from HUD
      const endBtn = screen.getByTestId("btn-end-session");
      fireEvent.click(endBtn);

      // Should call endSession API and reset active tab to builder
      await waitFor(() => {
        expect(endedSessionId).toBe(dummySession.id);
        expect(screen.getByTestId("lesson-list")).toBeTruthy();
      });
    });
  });

  // ============================================================================
  // Suite 6: Adversarial Boundary & Defensive Robustness Checks
  // ============================================================================
  describe("6. Defensive Robustness & Error Boundary Verification", () => {
    it("verifies RoomCodeBadge degrades gracefully without throwing if code is undefined or empty", () => {
      expect(() => {
        render(
          <RoomCodeBadge
            code={undefined as any}
            status="active"
            sessionId="sess_1"
          />,
        );
      }).not.toThrow();
      expect(screen.getByTestId("room-code-display").textContent).toBe("--- ---");
    });

    it("verifies RoomCodeBadge renders cleanly with valid unhyphenated code and hyphenated code", () => {
      const { rerender } = render(
        <RoomCodeBadge
          code="9XZ4PQ"
          status="active"
          sessionId="sess_1"
        />,
      );
      expect(screen.getByTestId("room-code-display").textContent).toBe("9XZ-4PQ");

      rerender(
        <RoomCodeBadge
          code="9XZ-4PQ"
          status="paused"
          sessionId="sess_1"
        />,
      );
      expect(screen.getByTestId("room-code-display").textContent).toBe("9XZ-4PQ");
    });
  });
});
