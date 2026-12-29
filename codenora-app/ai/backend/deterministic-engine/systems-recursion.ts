/**
 * SMART ZERO Deterministic Engine — Recursion, OS & Networking Simulators
 */

import {
  solveBankersAlgorithm,
  verifyBankersResult,
} from "../../architecture/deterministic-verifier";

import type { BankersInput } from "../../architecture/deterministic-verifier";
import type { TeachingResponse } from "../../teaching-contract";

// ==========================================================================
// 8. Tower of Hanoi Simulator (Exact Recursive Move Sequence for 4+ Disks)
// ==========================================================================
export function simulateTowerOfHanoi(diskCount: number): TeachingResponse {
  const pegs: Record<"A" | "B" | "C", number[]> = {
    A: Array.from({ length: diskCount }, (_, i) => i + 1), // index 0 = top (smallest disk 1)
    B: [],
    C: [],
  };

  const clonePegs = () => ({
    A: [...pegs.A],
    B: [...pegs.B],
    C: [...pegs.C],
  });

  const buildPegActions = (
    state: Record<"A" | "B" | "C", number[]>,
    movedDisk?: number,
    destPeg?: "A" | "B" | "C",
    isFinal = false,
  ) => {
    const renderPeg = (pegId: "A" | "B" | "C", label: string) => ({
      type: "create_stack" as const,
      id: `peg-${pegId.toLowerCase()}`,
      label,
      elements:
        state[pegId].length > 0
          ? state[pegId].map((d) => ({
              value: `D${d}`,
              highlight: isFinal
                ? ("found" as const)
                : d === movedDisk && pegId === destPeg
                ? ("target" as const)
                : undefined,
            }))
          : [{ value: "Empty", highlight: "eliminated" as const }],
    });

    return [
      renderPeg("A", "Peg A (Source)"),
      renderPeg("B", "Peg B (Auxiliary)"),
      renderPeg("C", "Peg C (Destination)"),
    ];
  };

  const moves: Array<{
    disk: number;
    from: "A" | "B" | "C";
    to: "A" | "B" | "C";
    snapshot: Record<"A" | "B" | "C", number[]>;
  }> = [];

  const solve = (
    n: number,
    from: "A" | "B" | "C",
    to: "A" | "B" | "C",
    aux: "A" | "B" | "C",
  ) => {
    if (n === 0) return;
    solve(n - 1, from, aux, to);
    const disk = pegs[from].shift()!;
    pegs[to].unshift(disk);
    moves.push({ disk, from, to, snapshot: clonePegs() });
    solve(n - 1, aux, to, from);
  };

  const initialSnapshot = clonePegs();
  const initialScene = buildPegActions(initialSnapshot);

  solve(diskCount, "A", "C", "B");

  const totalMoves = moves.length;
  const transformations = moves.map((mv, idx) => {
    const moveNum = idx + 1;
    const isLast = moveNum === totalMoves;
    return {
      id: `hanoi-move-${moveNum}`,
      title: `Move ${moveNum}/${totalMoves}: Disk ${mv.disk} (${mv.from} → ${mv.to})`,
      explanation: isLast
        ? `Move Disk ${mv.disk} from Peg ${mv.from} to Peg ${mv.to}. All ${diskCount} disks are now stacked on Peg C in ${totalMoves} moves! Time Complexity: O(2^n), Space: O(n).`
        : `Move Disk ${mv.disk} from top of Peg ${mv.from} to Peg ${mv.to} (never placing a larger disk onto a smaller one).`,
      calculations: `Move #${moveNum} of ${totalMoves} = 2^${diskCount} - 1`,
      operations: buildPegActions(mv.snapshot, mv.disk, mv.to, isLast),
    };
  });

  return {
    topic: `Tower of Hanoi (${diskCount} Disks, ${totalMoves} Moves)`,
    message: `Solved Tower of Hanoi for ${diskCount} disks in ${totalMoves} moves (2^${diskCount} - 1).`,
    visual_actions: initialScene,
    visualLesson: {
      id: `hanoi-deterministic-${Date.now()}`,
      title: `Tower of Hanoi (${diskCount} Disks)`,
      concept: "tower_of_hanoi",
      initialScene,
      transformations,
      capabilities: ["explain", "code", "analyze", "practice"],
    },
    explanation_steps: transformations.map((t) => t.title),
  };
}

// ==========================================================================
// 11. Banker's Algorithm Simulator (Need Matrix, Work Vector & Safe Sequence)
// ==========================================================================
export function simulateBankersAlgorithm(prompt: string): TeachingResponse {
  // Default textbook Silberschatz instance (P0..P4, Resources A,B,C -> Safe Sequence <P1, P3, P4, P0, P2>)
  const input: BankersInput = {
    processes: ["P0", "P1", "P2", "P3", "P4"],
    resources: ["A", "B", "C"],
    allocation: [
      [0, 1, 0],
      [2, 0, 0],
      [3, 0, 2],
      [2, 1, 1],
      [0, 0, 2],
    ],
    max: [
      [7, 5, 3],
      [3, 2, 2],
      [9, 0, 2],
      [2, 2, 2],
      [4, 3, 3],
    ],
    available: [3, 3, 2],
  };

  // Allow overriding initial available triple if prompt specifies "available [x, y, z]" or "available x y z"
  const availMatch = prompt.match(/available\s*[:=]?\s*\[?\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)\s*\]?/i);
  if (availMatch) {
    input.available = [
      parseInt(availMatch[1], 10),
      parseInt(availMatch[2], 10),
      parseInt(availMatch[3], 10),
    ];
  }

  const solution = solveBankersAlgorithm(input);
  const verification = verifyBankersResult(input, solution.safeSequence);
  const completedSet = new Set<string>();

  const buildMatrices = (
    currentWork: number[],
    activeProc?: string,
    safeSeq: string[] = [],
    showNeed: boolean = true,
  ) => {
    const rows = input.processes.map((proc, idx) => {
      const alloc = input.allocation[idx].join(" ");
      const max = input.max[idx].join(" ");
      const need = showNeed ? solution.need[idx].join(" ") : "Pending";
      const status =
        proc === activeProc
          ? "RUNNING"
          : completedSet.has(proc)
          ? "FINISHED"
          : "Waiting";
      return [proc, alloc, max, need, status];
    });

    const highlights: Array<{ row: number; col: number; color: "found" | "mid" | "target" }> = [];
    input.processes.forEach((proc, idx) => {
      if (proc === activeProc) {
        highlights.push({ row: idx, col: 0, color: "mid" });
        highlights.push({ row: idx, col: 3, color: "target" });
      } else if (completedSet.has(proc)) {
        highlights.push({ row: idx, col: 4, color: "found" });
      }
    });

    return [
      {
        type: "create_matrix" as const,
        id: "bankers-table",
        label: "Banker's Algorithm Resource Matrix (A B C)",
        colHeaders: ["Process", "Allocation", "Max", "Need (Max-Alloc)", "Status"],
        rows,
        highlights,
      },
      {
        type: "create_array" as const,
        id: "work-vector",
        label: `Available / Work Vector (A=${currentWork[0]}, B=${currentWork[1]}, C=${currentWork[2]})`,
        elements: input.resources.map((resName, idx) => ({
          value: `${resName}:${currentWork[idx]}`,
          highlight: activeProc ? ("found" as const) : ("mid" as const),
        })),
      },
      {
        type: "create_array" as const,
        id: "safe-seq-array",
        label: "Safe Execution Sequence",
        elements:
          safeSeq.length > 0
            ? safeSeq.map((p) => ({ value: p, highlight: "found" as const }))
            : [{ value: "None", highlight: "mid" as const }],
      },
    ];
  };

  const initialScene = buildMatrices([...input.available], undefined, [], true);
  const transformations: any[] = [];
  const explanationSteps: string[] = [];

  const needStepTitle = "Compute Need = Max - Allocation";
  explanationSteps.push(needStepTitle);
  transformations.push({
    id: "bankers-need-init",
    title: needStepTitle,
    explanation: `Calculate Need[i] = Max[i] - Allocation[i] for every process. Initial Work = Available = [${input.available.join(", ")}].`,
    calculations: input.processes
      .map((p, i) => `${p}: [${solution.need[i].join(",")}]`)
      .join(" | "),
    operations: buildMatrices([...input.available], undefined, [], true),
  });

  const runningSeq: string[] = [];
  for (const s of solution.steps) {
    completedSet.add(s.process);
    runningSeq.push(s.process);
    const title = `Grant ${s.process}: Need [${s.needRow.join(",")}] ≤ Work [${s.workBefore.join(",")}]`;
    explanationSteps.push(title);
    transformations.push({
      id: `bankers-step-${s.step}`,
      title,
      explanation: `${s.process} finishes because Need [${s.needRow.join(", ")}] ≤ Work [${s.workBefore.join(", ")}]. After execution it releases Allocation back to Work → [${s.workAfter.join(", ")}].`,
      calculations: `Work: [${s.workBefore.join(",")}] + Alloc(${s.process}) = [${s.workAfter.join(",")}] | Safe=<${runningSeq.join(", ")}>`,
      operations: buildMatrices(s.workAfter, s.process, [...runningSeq], true),
    });
  }

  const finalTitle = solution.isSafe
    ? `System Safe: <${solution.safeSequence.join(", ")}>`
    : "System Unsafe (Deadlock Possible)";
  explanationSteps.push(finalTitle);
  transformations.push({
    id: "bankers-complete",
    title: finalTitle,
    explanation: solution.isSafe
      ? `All ${input.processes.length} processes can complete without deadlock. Verified safe sequence: <${solution.safeSequence.join(", ")}> (Verified=${verification.verified}).`
      : `No safe sequence exists with Work=[${input.available.join(", ")}] — deadlock could occur.`,
    calculations: `Safe Sequence: <${solution.safeSequence.join(", ")}> | Complexity: O(m * n^2)`,
    operations: buildMatrices(
      solution.steps.length > 0
        ? solution.steps[solution.steps.length - 1].workAfter
        : input.available,
      undefined,
      solution.safeSequence,
      true,
    ),
  });

  return {
    topic: "Banker's Algorithm (Deadlock Avoidance)",
    message: solution.isSafe
      ? `Banker's Algorithm found verified safe sequence <${solution.safeSequence.join(", ")}> starting from Available=[${input.available.join(", ")}].`
      : `Banker's Algorithm determined the state is UNSAFE starting from Available=[${input.available.join(", ")}].`,
    visual_actions: initialScene,
    visualLesson: {
      id: `bankers-deterministic-${Date.now()}`,
      title: "Banker's Algorithm Safety Check",
      concept: "bankers_algorithm",
      initialScene,
      transformations,
      capabilities: ["explain", "code", "analyze", "practice"],
    },
    explanation_steps: explanationSteps,
  };
}

// ==========================================================================
// 12. TCP Three-Way Handshake Simulator (Sequence Actors, Messages & States)
// ==========================================================================
export function simulateTcpHandshake(prompt: string): TeachingResponse {
  const clientSeqMatch = prompt.match(/client\s*seq\s*=\s*(\d+)|\bseq\s*=\s*(\d+)/i);
  const clientIsn = clientSeqMatch
    ? parseInt(clientSeqMatch[1] || clientSeqMatch[2], 10)
    : 100;
  const serverIsn = 300;

  const buildStateTable = (
    clientState: string,
    serverState: string,
    lastSegment: string,
    seqAck: string,
  ) => ({
    type: "create_matrix" as const,
    id: "tcp-state-table",
    label: "TCP Connection State & Sequence Numbers",
    colHeaders: ["Endpoint / Step", "State", "Segment", "Seq / Ack"],
    rows: [
      ["Client", clientState, lastSegment, seqAck],
      ["Server", serverState, lastSegment, `Client ISN=${clientIsn}, Server ISN=${serverIsn}`],
    ],
    highlights: [
      { row: 0, col: 1, color: clientState === "ESTABLISHED" ? ("found" as const) : ("mid" as const) },
      { row: 1, col: 1, color: serverState === "ESTABLISHED" ? ("found" as const) : ("mid" as const) },
    ],
  });

  const initialScene: any[] = [
    {
      type: "create_box",
      id: "client",
      label: "Client\nState: CLOSED",
      role: "actor",
      style: { backgroundColor: "#dbeafe", strokeColor: "#2563eb" },
    },
    {
      type: "create_box",
      id: "server",
      label: "Server\nState: LISTEN",
      role: "actor",
      style: { backgroundColor: "#ede9fe", strokeColor: "#7c3aed" },
    },
    buildStateTable("CLOSED", "LISTEN", "Idle", `ISN_c=${clientIsn}, ISN_s=${serverIsn}`),
  ];

  const transformations: any[] = [
    {
      id: "tcp-step-1-syn",
      title: `Step 1: Client sends SYN (seq=${clientIsn})`,
      explanation: `Client initiates the active open by transmitting a SYN segment with Initial Sequence Number seq=${clientIsn}, transitioning from CLOSED to SYN-SENT.`,
      calculations: `Flags: SYN=1 | seq=${clientIsn} | Client: CLOSED → SYN-SENT`,
      operations: [
        {
          type: "update",
          target: "client",
          label: "Client\nState: SYN-SENT",
        },
        {
          type: "create_arrow",
          id: "msg-syn",
          from: "client",
          to: "server",
          label: `1. SYN (seq=${clientIsn})`,
          direction: "forward",
          role: "message",
        },
        buildStateTable("SYN-SENT", "LISTEN", "SYN", `seq=${clientIsn}`),
      ],
    },
    {
      id: "tcp-step-2-syn-ack",
      title: `Step 2: Server replies SYN-ACK (seq=${serverIsn}, ack=${clientIsn + 1})`,
      explanation: `Server receives SYN (seq=${clientIsn}), allocates connection state, transitions to SYN-RECEIVED, and responds with SYN-ACK acknowledging client ISN+1 (${clientIsn + 1}) and sending its own seq=${serverIsn}.`,
      calculations: `Flags: SYN=1, ACK=1 | seq=${serverIsn}, ack=${clientIsn + 1}`,
      operations: [
        {
          type: "update",
          target: "server",
          label: "Server\nState: SYN-RECEIVED",
        },
        {
          type: "create_arrow",
          id: "msg-syn-ack",
          from: "server",
          to: "client",
          label: `2. SYN-ACK (seq=${serverIsn}, ack=${clientIsn + 1})`,
          direction: "forward",
          role: "message",
        },
        buildStateTable("SYN-SENT", "SYN-RECEIVED", "SYN-ACK", `seq=${serverIsn}, ack=${clientIsn + 1}`),
      ],
    },
    {
      id: "tcp-step-3-ack",
      title: `Step 3: Client sends ACK (seq=${clientIsn + 1}, ack=${serverIsn + 1})`,
      explanation: `Client verifies ack=${clientIsn + 1}, enters ESTABLISHED, and sends final ACK (ack=${serverIsn + 1}). Upon receipt, Server enters ESTABLISHED — full-duplex TCP connection is open.`,
      calculations: `Flags: ACK=1 | seq=${clientIsn + 1}, ack=${serverIsn + 1} | Both ESTABLISHED`,
      operations: [
        {
          type: "update",
          target: "client",
          label: "Client\nState: ESTABLISHED",
        },
        {
          type: "update",
          target: "server",
          label: "Server\nState: ESTABLISHED",
        },
        {
          type: "create_arrow",
          id: "msg-ack",
          from: "client",
          to: "server",
          label: `3. ACK (seq=${clientIsn + 1}, ack=${serverIsn + 1})`,
          direction: "forward",
          role: "message",
        },
        buildStateTable("ESTABLISHED", "ESTABLISHED", "ACK", `seq=${clientIsn + 1}, ack=${serverIsn + 1}`),
      ],
    },
  ];

  return {
    topic: "TCP Three-Way Handshake",
    message: `TCP Three-Way Handshake complete: Client SYN(seq=${clientIsn}) → Server SYN-ACK(seq=${serverIsn}, ack=${clientIsn + 1}) → Client ACK(seq=${clientIsn + 1}, ack=${serverIsn + 1}) → ESTABLISHED.`,
    visual_actions: initialScene,
    visualLesson: {
      id: `tcp-handshake-deterministic-${Date.now()}`,
      title: "TCP Three-Way Handshake",
      concept: "tcp_handshake",
      initialScene,
      transformations,
      capabilities: ["explain", "analyze", "practice"],
    },
    explanation_steps: transformations.map((t) => t.title),
  };
}
