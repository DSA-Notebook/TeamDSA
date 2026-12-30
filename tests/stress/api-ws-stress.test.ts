import http from "node:http";

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import WebSocket from "ws";

import {
  setupStressTestContext,
  teardownStressTestContext,
} from "./api-ws-stress.test-helpers";

import type { StressTestContext } from "./api-ws-stress.test-helpers";

describe("Challenger M1-2: API & WebSocket Sync Stress Suite", () => {
  let ctx: StressTestContext;
  let baseUrl: string;
  let wsUrl: string;
  let teacherToken: string;
  let studentToken: string;
  let guestToken: string;
  let teacherId: string;
  let studentId: string;
  let sessionId: string;
  let joinCode: string;

  beforeAll(async () => {
    ctx = await setupStressTestContext();
    ({
      baseUrl,
      wsUrl,
      teacherToken,
      studentToken,
      guestToken,
      teacherId,
      studentId,
      sessionId,
      joinCode,
    } = ctx);
  });

  afterAll(async () => {
    await teardownStressTestContext(ctx);
  });

  // =========================================================================
  // CATEGORY 1: API Router Stress, Payload Validation & Size Limits
  // =========================================================================
  describe("Category 1: API Router Malformed Payloads, Invalid Routes & Size Limits", () => {
    it("rejects malformed syntax JSON payloads with 400 INVALID_JSON", async () => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"email": "broken@test.com", "password": ',
      });

      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.success).toBe(false);
      expect(json.code).toBe("INVALID_JSON");
    });

    it("rejects non-JSON string payloads with 400 INVALID_JSON", async () => {
      const res = await fetch(`${baseUrl}/api/sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${teacherToken}`,
        },
        body: "<<<NOT_A_JSON_OBJECT>>>",
      });

      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.success).toBe(false);
      expect(json.code).toBe("INVALID_JSON");
    });

    it("returns 404 NOT_FOUND for non-existent API routes", async () => {
      const res = await fetch(`${baseUrl}/api/non_existent_resource_endpoint`);
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.success).toBe(false);
      expect(json.code).toBe("NOT_FOUND");
    });

    it("returns 404 NOT_FOUND when invoking unsupported HTTP method on existing route", async () => {
      // /api/sessions/code/:joinCode only supports GET
      const res = await fetch(`${baseUrl}/api/sessions/code/${joinCode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fake: "data" }),
      });

      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.success).toBe(false);
      expect(json.code).toBe("NOT_FOUND");
    });

    it("validates missing parameters across auth, session, and permission endpoints", async () => {
      // 1. Register missing email
      const regMissingEmail = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: "123", name: "Bob", role: "student" }),
      });
      expect(regMissingEmail.status).toBe(400);

      // 2. Register invalid role
      const regInvalidRole = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "hacker@test.com",
          password: "123",
          name: "Hacker",
          role: "superadmin",
        }),
      });
      expect(regInvalidRole.status).toBe(400);
      const roleJson = await regInvalidRole.json();
      expect(roleJson.code).toBe("INVALID_ROLE");

      // 3. Login missing password
      const loginMissingPw = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "prof@smartzero.edu" }),
      });
      expect(loginMissingPw.status).toBe(400);

      // 4. Session creation missing title
      const sessMissingTitle = await fetch(`${baseUrl}/api/sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${teacherToken}`,
        },
        body: JSON.stringify({ lessonId: "some-lesson" }),
      });
      expect(sessMissingTitle.status).toBe(400);

      // 5. Session mode invalid enum
      const invalidModeRes = await fetch(
        `${baseUrl}/api/sessions/${sessionId}/mode`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${teacherToken}`,
          },
          body: JSON.stringify({ mode: "chaos_mode" }),
        },
      );
      expect(invalidModeRes.status).toBe(400);
      const modeJson = await invalidModeRes.json();
      expect(modeJson.code).toBe("INVALID_MODE");

      // 6. Permissions missing studentId
      const permMissingStudent = await fetch(
        `${baseUrl}/api/sessions/${sessionId}/permissions`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${teacherToken}`,
          },
          body: JSON.stringify({ canDraw: true }),
        },
      );
      expect(permMissingStudent.status).toBe(400);
    });

    it("verifies payload size limit behavior for requests exceeding 10MB", async () => {
      // Node's HTTP client or raw socket test for > 10MB payload:
      // Router has MAX_BODY_SIZE = 10 * 1024 * 1024.
      // We send 10.5 MB of data via raw http.request to verify rejection.
      const port = ctx.serverInstance.port;
      const oversizedChunkSize = 10.5 * 1024 * 1024;
      const oversizedBuffer = Buffer.alloc(oversizedChunkSize, 65); // 'A's

      const result = await new Promise<{
        statusCode: number | null;
        errorOccurred: boolean;
      }>((resolve) => {
        const req = http.request(
          {
            hostname: "localhost",
            port,
            path: "/api/sessions",
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${teacherToken}`,
              "Content-Length": oversizedBuffer.length,
            },
          },
          (res) => {
            resolve({
              statusCode: res.statusCode || null,
              errorOccurred: false,
            });
          },
        );

        req.on("error", () => {
          // req.destroy() on server may trigger ECONNRESET on client
          resolve({ statusCode: null, errorOccurred: true });
        });

        // Write oversized buffer
        req.write(oversizedBuffer);
        req.end();
      });

      // Server either successfully responds with 413 PAYLOAD_TOO_LARGE or closes socket cleanly
      if (result.statusCode !== null) {
        expect(result.statusCode).toBe(413);
      } else {
        expect(result.errorOccurred).toBe(true);
      }
    });

    it("successfully accepts normal payloads within size limit (< 10MB)", async () => {
      // 500 KB scene data
      const elements: any[] = [];
      for (let i = 0; i < 500; i++) {
        elements.push({
          id: `elem-stress-${i}`,
          type: "rectangle",
          x: i * 2,
          y: i * 2,
          width: 100,
          height: 100,
          customData: { note: "x".repeat(500) },
        });
      }

      const res = await fetch(
        `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${teacherToken}`,
          },
          body: JSON.stringify({ elements }),
        },
      );

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.elements.length).toBe(500);
    });
  });

  // =========================================================================
  // CATEGORY 2: Security & Unauthorized API Access Rejection
  // =========================================================================
  describe("Category 2: Unauthorized API Access Rejection & RBAC", () => {
    it("rejects unauthenticated requests to protected endpoints with 401 UNAUTHORIZED", async () => {
      // Protected endpoint /api/auth/me without header
      const meRes = await fetch(`${baseUrl}/api/auth/me`);
      expect(meRes.status).toBe(401);
      const meJson = await meRes.json();
      expect(meJson.code).toBe("UNAUTHORIZED");

      // Protected endpoint /api/sessions without header
      const sessRes = await fetch(`${baseUrl}/api/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Unauth Class" }),
      });
      expect(sessRes.status).toBe(401);

      // Protected endpoint /api/whiteboard/snapshot
      const wbRes = await fetch(
        `${baseUrl}/api/whiteboard/snapshot/session_shared/${sessionId}`,
      );
      expect(wbRes.status).toBe(401);
    });

    it("rejects malformed token formats with 401 UNAUTHORIZED", async () => {
      const nonBearer = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: "Basic dXNlcjpwYXNz" },
      });
      expect(nonBearer.status).toBe(401);

      const emptyBearer = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: "Bearer " },
      });
      expect(emptyBearer.status).toBe(401);

      const garbageToken = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: "Bearer this.is.garbage" },
      });
      expect(garbageToken.status).toBe(401);
    });

    it("rejects tokens with forged/tampered HMAC signatures with 401 UNAUTHORIZED", async () => {
      // Split teacherToken into [header, payload, signature]
      const parts = teacherToken.split(".");
      expect(parts.length).toBe(3);

      // 1. Mutate signature
      const tamperedSignature = `${parts[0]}.${parts[1]}.${
        parts[2].endsWith("A")
          ? `${parts[2].slice(0, -1)}B`
          : `${parts[2].slice(0, -1)}A`
      }`;

      const resSig = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${tamperedSignature}` },
      });
      expect(resSig.status).toBe(401);

      // 2. Mutate payload to elevate role from student to teacher
      const studentParts = studentToken.split(".");
      const decodedPayload = JSON.parse(
        Buffer.from(studentParts[1], "base64url").toString("utf-8"),
      );
      decodedPayload.role = "teacher";
      const forgedPayloadB64 = Buffer.from(
        JSON.stringify(decodedPayload),
      ).toString("base64url");
      const forgedToken = `${studentParts[0]}.${forgedPayloadB64}.${studentParts[2]}`;

      const resForge = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${forgedToken}` },
      });
      expect(resForge.status).toBe(401);
    });

    it("enforces strict role-based access control (403 FORBIDDEN for student)", async () => {
      // Student attempting teacher endpoints
      const endpoints = [
        {
          method: "POST",
          path: "/api/lessons",
          body: { title: "Illegal Lesson" },
        },
        {
          method: "POST",
          path: "/api/sessions",
          body: { title: "Illegal Session" },
        },
        {
          method: "PATCH",
          path: `/api/sessions/${sessionId}/mode`,
          body: { mode: "collaborative" },
        },
        {
          method: "POST",
          path: `/api/sessions/${sessionId}/pause`,
          body: {},
        },
        {
          method: "POST",
          path: `/api/sessions/${sessionId}/resume`,
          body: {},
        },
        {
          method: "PATCH",
          path: `/api/sessions/${sessionId}/permissions`,
          body: { studentId, canDraw: true },
        },
        {
          method: "POST",
          path: `/api/sessions/${sessionId}/end`,
          body: {},
        },
      ];

      for (const ep of endpoints) {
        const res = await fetch(`${baseUrl}${ep.path}`, {
          method: ep.method,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${studentToken}`,
          },
          body: JSON.stringify(ep.body),
        });

        expect(
          res.status,
          `Expected 403 on ${ep.method} ${ep.path} for student`,
        ).toBe(403);
        const json = await res.json();
        expect(json.code).toBe("FORBIDDEN");
      }
    });

    it("rejects guest students from teacher endpoints with 403 FORBIDDEN", async () => {
      const res = await fetch(`${baseUrl}/api/sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${guestToken}`,
        },
        body: JSON.stringify({ title: "Guest Classroom" }),
      });
      expect(res.status).toBe(403);
    });
  });

  // =========================================================================
  // CATEGORY 3: WebSocket Connection Auth, Rapid Bursts & Concurrency
  // =========================================================================
  describe("Category 3: WebSocket Connection Auth, Rapid Bursts & Concurrency", () => {
    it("rejects unauthenticated or invalid WebSocket handshakes", async () => {
      // 1. Missing token
      await expect(
        new Promise((_, reject) => {
          const ws = new WebSocket(`${wsUrl}?sessionId=${sessionId}`);
          ws.on("open", () => reject(new Error("Should not connect")));
          ws.on("unexpected-response", (req, res) => {
            expect(res.statusCode).toBe(401);
            reject(new Error("HTTP 401"));
          });
          ws.on("error", () => {});
        }),
      ).rejects.toThrow("HTTP 401");

      // 2. Missing sessionId
      await expect(
        new Promise((_, reject) => {
          const ws = new WebSocket(`${wsUrl}?token=${studentToken}`);
          ws.on("open", () => reject(new Error("Should not connect")));
          ws.on("unexpected-response", (req, res) => {
            expect(res.statusCode).toBe(401);
            reject(new Error("HTTP 401"));
          });
          ws.on("error", () => {});
        }),
      ).rejects.toThrow("HTTP 401");

      // 3. Invalid token signature
      await expect(
        new Promise((_, reject) => {
          const ws = new WebSocket(
            `${wsUrl}?token=invalid.signature.token&sessionId=${sessionId}`,
          );
          ws.on("open", () => reject(new Error("Should not connect")));
          ws.on("unexpected-response", (req, res) => {
            expect(res.statusCode).toBe(401);
            reject(new Error("HTTP 401"));
          });
          ws.on("error", () => {});
        }),
      ).rejects.toThrow("HTTP 401");

      // 4. Non-existent sessionId
      await expect(
        new Promise((_, reject) => {
          const ws = new WebSocket(
            `${wsUrl}?token=${studentToken}&sessionId=non-existent-session-id`,
          );
          ws.on("open", () => reject(new Error("Should not connect")));
          ws.on("unexpected-response", (req, res) => {
            expect(res.statusCode).toBe(404);
            reject(new Error("HTTP 404"));
          });
          ws.on("error", () => {});
        }),
      ).rejects.toThrow("HTTP 404");
    });

    it("survives rapid join and leave bursts without resource exhaustion or server crash", async () => {
      const burstSize = 25;
      const connections: WebSocket[] = [];

      // Open 25 sockets simultaneously
      const openPromises = Array.from({ length: burstSize }).map((_, i) => {
        return new Promise<void>((resolve, reject) => {
          const ws = new WebSocket(
            `${wsUrl}?token=${guestToken}&sessionId=${sessionId}`,
          );
          connections.push(ws);
          ws.on("open", () => resolve());
          ws.on("error", reject);
        });
      });

      await Promise.all(openPromises);
      expect(connections.length).toBe(burstSize);

      // Immediately terminate half, and cleanly close the other half in rapid succession
      for (let i = 0; i < connections.length; i++) {
        if (i % 2 === 0) {
          connections[i].terminate(); // Abrupt drop
        } else {
          connections[i].close(); // Graceful close
        }
      }

      // Small pause to allow disconnect event loop to drain
      await new Promise((r) => setTimeout(r, 200));

      // Verify server is healthy by establishing a clean connection
      const healthCheckWs = new WebSocket(
        `${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`,
      );
      const isHealthy = await new Promise<boolean>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Timeout")), 3000);
        healthCheckWs.on("message", (data) => {
          const msg = JSON.parse(data.toString());
          if (msg.type === "SCENE_INIT") {
            clearTimeout(timeout);
            resolve(true);
          }
        });
        healthCheckWs.on("error", reject);
      });

      expect(isHealthy).toBe(true);
      healthCheckWs.close();
    });

    it("handles 30 concurrent connected clients with real-time broadcast fanout", async () => {
      const studentCount = 30;
      const studentSockets: WebSocket[] = [];
      const teacherWs = new WebSocket(
        `${wsUrl}?token=${teacherToken}&sessionId=${sessionId}`,
      );

      await new Promise((res) => teacherWs.on("open", res));

      // Connect 30 student sockets concurrently
      const connectPromises = Array.from({ length: studentCount }).map(() => {
        return new Promise<WebSocket>((resolve, reject) => {
          const ws = new WebSocket(
            `${wsUrl}?token=${guestToken}&sessionId=${sessionId}`,
          );
          ws.on("open", () => resolve(ws));
          ws.on("error", reject);
        });
      });

      const connected = await Promise.all(connectPromises);
      studentSockets.push(...connected);

      // Verify each student receives teacher's pointer update broadcast
      const receivedMessages = new Array(studentCount).fill(false);
      const receivePromises = studentSockets.map((ws, index) => {
        return new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(
            () => reject(new Error(`Timeout on client ${index}`)),
            5000,
          );
          ws.on("message", (data) => {
            const msg = JSON.parse(data.toString());
            if (
              msg.type === "POINTER_UPDATE" &&
              msg.payload.userId === teacherId &&
              msg.payload.x === 350
            ) {
              clearTimeout(timeout);
              receivedMessages[index] = true;
              resolve();
            }
          });
        });
      });

      // Teacher sends POINTER_UPDATE
      teacherWs.send(
        JSON.stringify({
          type: "POINTER_UPDATE",
          payload: { x: 350, y: 450, laserPointer: true },
        }),
      );

      await Promise.all(receivePromises);
      expect(receivedMessages.every((r) => r === true)).toBe(true);

      // Clean up sockets
      teacherWs.close();
      for (const s of studentSockets) {
        s.close();
      }
    });
  });
});
