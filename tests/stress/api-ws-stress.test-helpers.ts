import { createStandaloneServer } from "../../server/index";

export interface StressTestContext {
  serverInstance: any;
  baseUrl: string;
  wsUrl: string;
  teacherToken: string;
  studentToken: string;
  guestToken: string;
  teacherId: string;
  studentId: string;
  sessionId: string;
  joinCode: string;
}

export async function setupStressTestContext(): Promise<StressTestContext> {
  let serverInstance: any;
  let baseUrl: string;
  let wsUrl: string;
  let teacherToken: string;
  let studentToken: string;
  let guestToken: string;
  let teacherId: string;
  let studentId: string;
  let sessionId: string;
  let joinCode: string;

  const standalone = createStandaloneServer({ dbPath: ":memory:" });
  serverInstance = await standalone.listen(0);
  baseUrl = `http://localhost:${serverInstance.port}`;
  wsUrl = `ws://localhost:${serverInstance.port}/ws`;

  // Setup Teacher
  const teacherRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "challenger_teacher@smartzero.edu",
      password: "Teacher_Password_123!",
      name: "Professor Stress",
      role: "teacher",
    }),
  }).then((r) => r.json());
  teacherToken = teacherRes.data.token;
  teacherId = teacherRes.data.user.id;

  // Setup Registered Student
  const studentRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "challenger_student@smartzero.edu",
      password: "Student_Password_123!",
      name: "Student Challenger",
      role: "student",
    }),
  }).then((r) => r.json());
  studentToken = studentRes.data.token;
  studentId = studentRes.data.user.id;

  // Create a live session
  const sessionRes = await fetch(`${baseUrl}/api/sessions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${teacherToken}`,
    },
    body: JSON.stringify({
      title: "Stress Testing Live Session",
      initialMode: "lecture",
      allowStudentDraw: true,
    }),
  }).then((r) => r.json());
  sessionId = sessionRes.data.id;
  joinCode = sessionRes.data.code;

  // Setup Guest Student
  const guestRes = await fetch(`${baseUrl}/api/auth/guest-join`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Guest Stresser",
      sessionCode: joinCode,
    }),
  }).then((r) => r.json());
  guestToken = guestRes.data.token;
  return {
    serverInstance,
    baseUrl,
    wsUrl,
    teacherToken,
    studentToken,
    guestToken,
    teacherId,
    studentId,
    sessionId,
    joinCode,
  };
}

export async function teardownStressTestContext(
  ctx: StressTestContext | undefined,
): Promise<void> {
  if (ctx?.serverInstance?.close) {
    await ctx.serverInstance.close();
  }
}
