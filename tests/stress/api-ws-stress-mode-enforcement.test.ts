import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";
import WebSocket from "ws";
import { setupStressTestContext, teardownStressTestContext } from "./api-ws-stress.test-helpers";

import type { StressTestContext } from "./api-ws-stress.test-helpers";

describe("Challenger M1-2: API & WebSocket Sync Stress Suite", () => {
  let ctx: StressTestContext;
  let baseUrl: string;
  let wsUrl: string;
  let teacherToken: string;
  let studentToken: string;
  let guestToken: string;
  let sessionId: string;

  beforeAll(async () => {
    ctx = await setupStressTestContext();
    ({ baseUrl, wsUrl, teacherToken, studentToken, guestToken, sessionId } = ctx);
  });

  afterAll(async () => {
    await teardownStressTestContext(ctx);
  });

  // =========================================================================
  // CATEGORY 4: Authoritative Mode Enforcement (Student SCENE_UPDATE Rejection)
  // =========================================================================
  describe("Category 4: Authoritative Mode Enforcement", () => {
    let teacherWs: WebSocket;
    let studentWs: WebSocket;

    beforeAll(async () => {
      teacherWs = new WebSocket(
        `${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`,
      );
      studentWs = new WebSocket(
        `${wsUrl}?token=${studentToken}&sessionId=${sessionId}`,
      );
      await Promise.all([
        new Promise((res) => teacherWs.on("open", res)),
        new Promise((res) => studentWs.on("open", res)),
      ]);
    });

    afterAll(() => {
      teacherWs?.close();
      studentWs?.close();
    });

    it("strictly rejects student SCENE_UPDATE when session mode is 'lecture'", async () => {
      // 1. Ensure mode is 'lecture'
      teacherWs.send(
        JSON.stringify({
          type: "MODE_CHANGE",
          payload: { mode: "lecture" },
        }),
      );
      await new Promise((r) => setTimeout(r, 100));

      let teacherReceivedStudentUpdate = false;
      const messageListener = (data: any) => {
        const msg = JSON.parse(data.toString());
        if (
          msg.type === "SCENE_UPDATE" &&
          msg.payload?.elements?.some(
            (e: any) => e.id === "lecture-student-leak",
          )
        ) {
          teacherReceivedStudentUpdate = true;
        }
      };
      teacherWs.on("message", messageListener);

      // Student attempts to push SCENE_UPDATE in lecture mode
      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "lecture-student-leak",
                type: "rectangle",
                version: 10,
                x: 99,
                y: 99,
              },
            ],
          },
        }),
      );

      // Wait 300ms to observe any leak
      await new Promise((r) => setTimeout(r, 300));
      teacherWs.off("message", messageListener);

      // Verify teacher never received the student update
      expect(teacherReceivedStudentUpdate).toBe(false);

      // Verify authoritative snapshot from REST API does not contain this element
      const snapRes = await fetch(
        `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
        {
          headers: { Authorization: `Bearer ${teacherToken}` },
        },
      ).then((r) => r.json());

      const leaked = (snapRes.data?.elements || []).some(
        (e: any) => e.id === "lecture-student-leak",
      );
      expect(leaked).toBe(false);
    });

    it("permits student SCENE_UPDATE in 'collaborative' mode, but strictly rejects when paused", async () => {
      // 1. Teacher switches to collaborative mode
      teacherWs.send(
        JSON.stringify({
          type: "MODE_CHANGE",
          payload: { mode: "collaborative" },
        }),
      );
      await new Promise((r) => setTimeout(r, 100));

      // 2. Student sends update in collaborative mode -> Teacher MUST receive it
      const collabReceivePromise = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error("Timeout waiting for collab update")),
          3000,
        );
        const onMsg = (data: any) => {
          const msg = JSON.parse(data.toString());
          if (
            msg.type === "SCENE_UPDATE" &&
            msg.payload?.elements?.some(
              (e: any) => e.id === "student-collab-valid",
            )
          ) {
            clearTimeout(timeout);
            teacherWs.off("message", onMsg);
            resolve();
          }
        };
        teacherWs.on("message", onMsg);
      });

      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "student-collab-valid",
                type: "rectangle",
                version: 20,
                x: 100,
                y: 100,
              },
            ],
          },
        }),
      );

      await collabReceivePromise;

      // 3. Teacher PAUSES session
      teacherWs.send(
        JSON.stringify({
          type: "PAUSE_SESSION",
          payload: {},
        }),
      );
      await new Promise((r) => setTimeout(r, 100));

      // 4. Student attempts to send SCENE_UPDATE while session is paused
      let pausedLeakReceived = false;
      const pauseListener = (data: any) => {
        const msg = JSON.parse(data.toString());
        if (
          msg.type === "SCENE_UPDATE" &&
          msg.payload?.elements?.some(
            (e: any) => e.id === "student-paused-leak",
          )
        ) {
          pausedLeakReceived = true;
        }
      };
      teacherWs.on("message", pauseListener);

      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "student-paused-leak",
                type: "text",
                version: 30,
                text: "Unauthorized Draw While Paused",
              },
            ],
          },
        }),
      );

      await new Promise((r) => setTimeout(r, 300));
      teacherWs.off("message", pauseListener);

      expect(pausedLeakReceived).toBe(false);

      // 5. Teacher RESUMES session
      teacherWs.send(
        JSON.stringify({
          type: "RESUME_SESSION",
          payload: {},
        }),
      );
      await new Promise((r) => setTimeout(r, 100));

      // 6. Student sends update after resume -> Must succeed
      const resumePromise = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error("Timeout waiting for resume update")),
          3000,
        );
        const onResume = (data: any) => {
          const msg = JSON.parse(data.toString());
          if (
            msg.type === "SCENE_UPDATE" &&
            msg.payload?.elements?.some(
              (e: any) => e.id === "student-resumed-valid",
            )
          ) {
            clearTimeout(timeout);
            teacherWs.off("message", onResume);
            resolve();
          }
        };
        teacherWs.on("message", onResume);
      });

      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "student-resumed-valid",
                type: "rectangle",
                version: 40,
                x: 150,
                y: 150,
              },
            ],
          },
        }),
      );

      await resumePromise;
    });

    it("protects locked template elements from student modification even in collaborative mode", async () => {
      // 1. Teacher starts an activity with a locked template element
      teacherWs.send(
        JSON.stringify({
          type: "ACTIVITY_START",
          payload: {
            activityId: "act-template-protection",
            title: "Protected Template",
            templateElements: [
              {
                id: "locked-template-exercise",
                type: "text",
                text: "Do NOT edit this prompt",
                locked: true,
                version: 1,
                x: 50,
                y: 50,
              },
            ],
          },
        }),
      );

      await new Promise((r) => setTimeout(r, 200));

      // 2. Student attempts to overwrite/tamper with the locked template element
      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "locked-template-exercise",
                type: "text",
                text: "HACKED PROMPT CONTENT",
                version: 999,
                x: 0,
                y: 0,
              },
            ],
          },
        }),
      );

      await new Promise((r) => setTimeout(r, 300));

      // 3. Teacher checks snapshot -> text must still be original
      const snapRes = await fetch(
        `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
        {
          headers: { Authorization: `Bearer ${teacherToken}` },
        },
      ).then((r) => r.json());

      const templateEl = (snapRes.data?.elements || []).find(
        (e: any) => e.id === "locked-template-exercise",
      );
      expect(templateEl).toBeDefined();
      expect(templateEl.text).toBe("Do NOT edit this prompt");
      expect(templateEl.locked).toBe(true);
    });

    it("isolates student canvases in 'independent' mode (teacher receives work, peers do not)", async () => {
      // 1. Connect a second student (Student B)
      const studentBWs = new WebSocket(
        `${wsUrl}?token=${guestToken}&sessionId=${sessionId}`,
      );
      await new Promise((res) => studentBWs.on("open", res));

      // 2. Teacher switches to independent mode
      teacherWs.send(
        JSON.stringify({
          type: "MODE_CHANGE",
          payload: { mode: "independent" },
        }),
      );
      await new Promise((r) => setTimeout(r, 150));

      let studentBReceivedStudentA = false;
      const studentBListener = (data: any) => {
        const msg = JSON.parse(data.toString());
        if (
          msg.type === "SCENE_UPDATE" &&
          msg.payload?.elements?.some(
            (e: any) => e.id === "student-a-private-work",
          )
        ) {
          studentBReceivedStudentA = true;
        }
      };
      studentBWs.on("message", studentBListener);

      const teacherReceivePromise = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () =>
            reject(
              new Error("Teacher did not receive independent student work"),
            ),
          3000,
        );
        const onTeacherMsg = (data: any) => {
          const msg = JSON.parse(data.toString());
          if (
            msg.type === "SCENE_UPDATE" &&
            msg.payload?.elements?.some(
              (e: any) => e.id === "student-a-private-work",
            )
          ) {
            clearTimeout(timeout);
            teacherWs.off("message", onTeacherMsg);
            resolve();
          }
        };
        teacherWs.on("message", onTeacherMsg);
      });

      // Student A sends work
      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "student-a-private-work",
                type: "rectangle",
                version: 50,
                x: 200,
                y: 200,
              },
            ],
          },
        }),
      );

      // Teacher MUST receive student work in independent mode
      await teacherReceivePromise;

      // Small pause to confirm Student B received nothing
      await new Promise((r) => setTimeout(r, 200));
      studentBWs.off("message", studentBListener);
      expect(studentBReceivedStudentA).toBe(false);

      studentBWs.close();
    });

    it("survives malformed, garbage, or missing-payload WebSocket messages without crashing", async () => {
      // Send raw non-JSON text
      studentWs.send("THIS IS NOT JSON AT ALL");

      // Send JSON without payload
      studentWs.send(JSON.stringify({ type: "SCENE_UPDATE" }));
      studentWs.send(JSON.stringify({ type: "MODE_CHANGE" }));
      studentWs.send(JSON.stringify({ type: "POINTER_UPDATE" }));

      // Send completely unknown message type
      studentWs.send(
        JSON.stringify({
          type: "UNKNOWN_EXPLOIT_PACKET",
          payload: { hack: true },
        }),
      );

      // Send empty JSON
      studentWs.send("{}");

      // Small delay to ensure event loop processes all messages
      await new Promise((r) => setTimeout(r, 150));

      // Verify connection is still responsive by sending ping/pong
      const pongPromise = new Promise<boolean>((resolve) => {
        const onMsg = (data: any) => {
          // If we receive any response or stay open, server survived
          resolve(true);
        };
        studentWs.once("message", onMsg);
        studentWs.send(JSON.stringify({ type: "PONG" }));
        setTimeout(() => resolve(true), 200);
      });

      expect(await pongPromise).toBe(true);
      expect(studentWs.readyState).toBe(WebSocket.OPEN);
      expect(teacherWs.readyState).toBe(WebSocket.OPEN);
    });

    it("correctly reconciles concurrent element updates via versioning (last-write-wins by version)", async () => {
      // Switch to collaborative
      teacherWs.send(
        JSON.stringify({
          type: "MODE_CHANGE",
          payload: { mode: "collaborative" },
        }),
      );
      await new Promise((r) => setTimeout(r, 100));

      // Teacher establishes element version 10
      teacherWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "contested-element",
                type: "text",
                text: "Version 10 by Teacher",
                version: 10,
              },
            ],
          },
        }),
      );
      await new Promise((r) => setTimeout(r, 150));

      // Student tries to send an OLDER version (version 5) -> Must be rejected by reconciliation
      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "contested-element",
                type: "text",
                text: "Version 5 by Student (Stale)",
                version: 5,
              },
            ],
          },
        }),
      );
      await new Promise((r) => setTimeout(r, 200));

      // Snapshot must retain Version 10
      let snapRes = await fetch(
        `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
        {
          headers: { Authorization: `Bearer ${teacherToken}` },
        },
      ).then((r) => r.json());

      let el = snapRes.data.elements.find(
        (e: any) => e.id === "contested-element",
      );
      expect(el.text).toBe("Version 10 by Teacher");
      expect(el.version).toBe(10);

      // Student sends a NEWER version (version 15) -> Must be accepted and broadcast
      const version15Promise = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error("Timeout waiting for version 15 broadcast")),
          3000,
        );
        const onMsg = (data: any) => {
          const msg = JSON.parse(data.toString());
          if (
            msg.type === "SCENE_UPDATE" &&
            msg.payload?.elements?.some(
              (e: any) => e.id === "contested-element" && e.version === 15,
            )
          ) {
            clearTimeout(timeout);
            teacherWs.off("message", onMsg);
            resolve();
          }
        };
        teacherWs.on("message", onMsg);
      });

      studentWs.send(
        JSON.stringify({
          type: "SCENE_UPDATE",
          payload: {
            elements: [
              {
                id: "contested-element",
                type: "text",
                text: "Version 15 by Student (Newer)",
                version: 15,
              },
            ],
          },
        }),
      );

      // Verify real-time broadcast arrives immediately
      await version15Promise;

      // Wait 1100ms for debounced SQLite flush (1000ms debounce in sessionHub)
      await new Promise((r) => setTimeout(r, 1100));

      snapRes = await fetch(
        `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
        {
          headers: { Authorization: `Bearer ${teacherToken}` },
        },
      ).then((r) => r.json());

      el = snapRes.data.elements.find((e: any) => e.id === "contested-element");
      expect(el.text).toBe("Version 15 by Student (Newer)");
      expect(el.version).toBe(15);
      expect(el.customData?.lastAuthorRole).toBe("student");
    });
  });
});
