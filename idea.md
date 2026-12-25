# DSA Notebook

## Vision

DSA Notebook is an interactive AI-guided learning workspace and **digital DSA rough book** built on top of an Excalidraw-style whiteboard.

Its central idea is to turn the whiteboard into a live, stateful DSA environment where:

- **External AI agents act as visual teachers** via the **Model Context Protocol (MCP)**—teaching algorithms step by step with simultaneous explanations and live visual operations rather than static walls of text.
- **Learners explore and practice independently** using a built-in library of reusable, drag-and-drop DSA components alongside freehand whiteboard notes and diagrams.
- **AI and humans share the exact same canonical DSA components and semantic state**, enabling seamless collaboration on one shared canvas.

## MCP-First Experience

The primary way AI agents interact with DSA Notebook is through the **Model Context Protocol (MCP)**.

DSA Notebook provides an MCP server that exposes reusable DSA components and the tools needed to create, inspect, and manipulate them. A person can connect an MCP-compatible agent, such as Claude or Gemini, to DSA Notebook. The agent can then use the available components and tools to construct interactive DSA visualizations directly on the whiteboard.

People should not need to provide their own model API key to make this interaction possible. The agent they already use connects to DSA Notebook through MCP and works with the capabilities DSA Notebook exposes.

The MCP interface is centered on meaningful DSA objects and operations, rather than low-level instructions for drawing arbitrary shapes.

## Stateful DSA Components

DSA components are more than visual shapes. Each component represents a real conceptual structure, has meaningful state, and can maintain relationships with other components.

Examples include:

- **Linear structures:** arrays, strings, linked lists, stacks, and queues.
- **Non-linear structures:** trees, binary search trees, heaps, and graphs.
- **Algorithm concepts:** variables, pointers, indexes, nodes, references, loops, conditions, and functions.

An array, for example, has elements, indexes, a length, and an identity. A pointer can refer to an array index. A tree consists of nodes connected through parent-child relationships. These relationships are part of the underlying state, not merely visual connections.

The component set is intended to grow to cover the structures and concepts used throughout DSA.

## Tools for Working with DSA

Alongside the components, DSA Notebook exposes operations through MCP that let an agent work with the structures on the canvas.

These operations include creating structures and elements, updating values, moving pointers, changing variables, connecting nodes, traversing structures, comparing values, highlighting elements, and representing algorithm steps.

For example, an agent can create an array, add pointers such as `low`, `mid`, and `high`, move those pointers between indexes, update variables, and highlight the elements involved in each comparison.

The tools operate on the actual DSA objects and their state. The visual representation reflects those changes, so the canvas remains a live view of the underlying algorithm rather than a sequence of unrelated drawings.

## Interactive Whiteboard

The DSA components live inside a flexible, infinite whiteboard.

The canvas supports familiar whiteboard interactions such as drawing, writing text, adding shapes and arrows, moving and grouping objects, adding notes, zooming, and panning.

DSA components fit naturally into this environment. They can be arranged alongside handwritten explanations, code, annotations, and ordinary visual elements. A visualization should feel like someone is explaining an algorithm on a real whiteboard, not like a separate animation player.

## Live Algorithm Visualizations

An AI agent can use the MCP components and tools to construct an algorithm visualization and change it as the algorithm progresses.

For example, when exploring how to find the largest element in an array, the canvas might contain:

```text
        i
        ↓
[ 10 ][ 25 ][ 7 ][ 42 ][ 18 ]

largest = 10
```

As the algorithm proceeds, the pointer moves, comparisons are represented, and the `largest` variable changes. The student can see the current state at each step and understand how the result is reached.

The same idea applies to operations on linked lists, trees, graphs, stacks, queues, and other structures.

The visualization is not a one-way prerecorded animation. It is an interactive, step-by-step learning representation whose objects, state checkpoints, and teaching explanations stay synchronized as the algorithm is explored.

## Interactive Step-by-Step Learning Experience

Rather than passively reading chat text or watching a linear animation play from start to finish, the learner stays in control of every teaching step:

- **Simultaneous explanation and visual state:** Each teaching step pairs an explanation with exact DSA state operations and highlights on the live canvas.
- **Full step navigation:** Learners can move forward and backward (`Previous` / `Next`), pause to inspect the current state, or replay a step's operation to focus on what changed.
- **State diffs ("What changed"):** Every step surfaces clear semantic deltas—such as pointer movements, variable updates, and highlighted comparisons—between consecutive steps.
- **Safe experimentation and edit preservation:** Learners can edit component values, test alternative inputs, or annotate around the lesson without losing their work. Student DSA edits are preserved on that step with an explicit indicator (`Modified by you`) and explicit reset controls, while freehand annotations persist across steps.

## Reusable DSA Component Library (Digital Rough Book)

DSA Notebook serves as a purpose-built **digital rough book for DSA**. Instead of manually drawing boxes and arrows from scratch every time, learners can drag and drop—or insert via search/keyboard—ready-made stateful structures, atomic building blocks, and 1-click problem-pattern starters directly onto the infinite canvas:

- **Full structure & block library:** Arrays, Sliding Windows, Linked Lists (singly, doubly, circular), Stacks, Queues, Trees/BSTs, Tries, Graphs, DP Tables, HashMaps/HashSets, Recursion Call Stacks, semantic pointers (including first-class `null` targets and drag-to-connect node ports), reactive formulas, and live PASS/FAIL invariant watchers.
- **Playable dry-run trace & code sync:** Record step snapshots synced with active code lines, scrub or play back the dry run, and export Markdown tables or replayable JSON walkthroughs.

Crucially, **AI agents use this exact same component library and canonical state engine through MCP**. A component created manually by a learner can immediately be inspected and extended by the AI tutor, and a lesson created by the AI tutor can be freely edited by the learner.

## Unified, Modeless Workspace (Progressive Disclosure)

Instead of splitting the app into rigid `Teach`, `Practice`, and `Collaborate` modes, DSA Notebook operates as **one seamless, modeless whiteboard**:

- **Always-ready solo scratchpad:** Learners can build, edit, drag pointers, connect node ports, test invariants, and record dry-run traces at any time with zero AI dependency.
- **Always-live human + AI collaboration:** Whenever an external MCP client connects, it shares the exact same live canvas—with an optional **Pause AI canvas edits** toggle and non-spoiling **Socratic Hints** inside the `AI ready` popover.
- **Progressive-disclosure lessons:** Step-by-step AI lessons appear automatically whenever an MCP agent creates a learning session or adds a step, and can be collapsed to a compact pill or dismissed out of the way (with one-click restore) whenever the learner wants to experiment solo.

## A Shared, Context-Aware Canvas

The canvas is shared between the person and the connected AI agent.

A person can observe the visualization, add notes, draw around relevant parts, rearrange the whiteboard, and ask questions about what is currently shown. The agent can work with the existing structures and their current state, allowing the exploration to continue from where it is rather than always starting over.

For example, a student might ask why a pointer moved to a particular index, what would happen if an array value changed, or how the current state would differ for another input. The canvas provides the shared context for that discussion.

The same environment can support both AI-guided learning and a person manually demonstrating an algorithm. DSA objects remain meaningful and stateful in either case.

## Code and Explanations

Code, written explanations, and DSA visualizations can coexist on the same canvas.

A code example can sit beside the data structure it operates on. The visualization can show relevant values, indexes, pointers, and changes in state as the algorithm is explained. The goal is for the code, explanation, and visual representation to describe the same algorithmic process.

## Digital DSA Notebook and Problem-Solving Journal

DSA Notebook is a personal, interactive learning notebook where students can document, organise, visualise, experiment with and revisit their entire problem-solving journey.

Alongside stateful DSA components, the infinite whiteboard supports rich text explanations, headings, sticky notes, code blocks, mathematical expressions, checklists, problem statements, named sections and freehand annotations.

Learners can freely arrange these elements together on the same canvas, combining the flexibility of a traditional roughbook with the organisation of a digital notebook and the interactivity of an algorithm visualizer.

Students can document their understanding of a problem, initial thoughts, alternative approaches, failed attempts, observations, dry runs, code, complexity analysis, edge cases and key takeaways. Optional templates help learners structure their work without enforcing a particular problem-solving methodology.

Notebook content can be meaningfully connected to DSA objects. Explanations can reference variables, pointers, individual elements, nodes, code lines and captured algorithm states. Students can convert written example inputs into interactive structures and preserve intermediate states alongside their reasoning.

A unified checkpoint system allows learners and external MCP agents to capture, explain, navigate, replay and experiment with individual stages of a solution. Historical checkpoints preserve the original reasoning while allowing safe exploration of alternative inputs.

Notebooks are organised through optional chapters, pages, sections, headings, bookmarks and internal references, making accumulated knowledge easy to navigate and revise.

External AI agents can collaborate through MCP using the same notebook components available to the learner. They can explain concepts, annotate existing work, demonstrate algorithmic operations, ask guiding questions and help organise student-authored content while respecting learner ownership and control.

The notebook remains fully useful without AI. Its fundamental purpose is to help students independently develop intuition, preserve their thought processes, learn from mistakes and build a personal collection of interactive DSA knowledge.

## Product Direction

The initial focus of DSA Notebook is the MCP-based experience: reusable DSA components, the MCP tools for working with them, and an interactive whiteboard where connected AI agents can create and manipulate visualizations.

A direct API-based integration may be considered later. It is not the primary direction of the initial product.

## Core Idea

**DSA Notebook combines an AI visual teacher, an interactive step-by-step visual workspace, and a digital DSA rough book on one shared whiteboard. Through MCP and a unified reusable component library, learners understand by watching synchronized explanations and state changes, learn by navigating and inspecting every step, and master concepts by experimenting directly alongside their AI tutor.**
