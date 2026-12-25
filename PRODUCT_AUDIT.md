# DSA Notebook product audit

**Decision** — Keep the single canvas. Prioritize trust in what a student sees, saves and replays. I could drag a list node onto a page and read its identity back through MCP. I could also export a binary search trace containing Two Sum II code, or see a different first array element from the tutor while edits were paused. More structures would amplify these problems.

## A. Project understanding

I used [idea.md](idea.md) as the specification, including its most demanding promise. A learner should be able to predict a change, try it by hand, explain it with a sketch, ask a tutor about that exact state, then retrace the reasoning without losing the sketch. Beginners need to see what an index references. Interview candidates need quick counterexamples and recoverable mistakes. A tutor needs to know which attempt the student is looking at.

**Where it earns its place.** For one calculation on a tiny input, paper still wins on setup. For a second attempt, a linked pointer, reactive midpoint and recoverable step can save redrawing the entire problem. An ordinary whiteboard can keep the doodles. A visualizer can show a correct run. The distinctive opportunity here is to preserve the learner's *wrong* run and let them investigate the first point of divergence in place. I would already choose this for a short guided search. I would keep a second copy of my work before comparing approaches.

### Implementation and evidence

- The active route in [AppShell](codenora-app/src/shell/AppShell.tsx) opens the editor. The Excalidraw scene carries ordinary marks and generated elements. [Renderer](codenora-app/src/dsa-mcp/dsaCanvasRenderer.ts) projects semantic objects into labels, cells, links and hit targets. One conceptual object can contribute many page items.
- [State engine](server/dsa/dsaStateModel.ts) owns structures, free nodes, pointers, variables and operations. [Lesson model](server/dsa/learningSessionModel.ts) tracks checkpoints, changes and student modifications. [Live panel](codenora-app/src/dsa-mcp/DsaVariablePointerPanel.tsx) has a separate trace and code workflow. These histories can describe different attempts.
- [Bridge hook](codenora-app/src/dsa-mcp/useDsaMcpBridge.ts) handles local actions and WebSocket synchronization. [Hub](server/mcp/dsaBridgeHub.ts) routes to browser sessions. [MCP server](server/mcp/dsaMcpServer.ts) exposes semantic commands. HTTP tools/list returned **88** tools, although the README architecture paragraph says 25. The teaching client can use the protocol without a model key in the notebook.
- **Observed** means headless Chromium via Python Playwright, guest profile, local Vite at 127.0.0.1 port 3191, 1280×720 unless specified. I initialized Streamable HTTP MCP at /mcp, enumerated tools and sessions, sent tools/call requests, inspected responses and checked browser output. One active notebook, multiple pages. The client was a test script acting as tutor. Problem reasoning was supplied by the auditor. No hosted model or online judge participated.
- **Reviewed** means source, visible controls or automated coverage only. Priorities, educational impact, satisfaction and comparisons with paper are expert judgments. No student study, retention measurement, assistive technology certification or frame timing study was conducted. Screenshots are of temporary sample data. The working tree already contained substantial edits.
- **Limits** — This is feature-family coverage, not every control permutation. I did not verify external sign-in, cloud persistence, real class participation, share delivery, STDIO, all 88 commands, every pattern, file import, native clipboard, every node-port gesture, every reset path, touch devices or cross-browser behavior. The desktop browser was resized for the narrow screenshots. I did not establish whether ordinary Undo recovers a replaced semantic board. No permanent data loss is claimed.

## B. Existing feature audit

O = observed directly, R = reviewed. Where both appear, the named experiment defines the observed scope. Priorities refer to the next change.

| Feature | Current behaviour | What works well | Problems | Recommended improvement | Priority |
|---|---|---|---|---|---|
| Guest entry and save O | Opens Notebook 1 with save status | Immediate drawing | Saved gives little scope information | Say “Saved on this device” for guests | P2 |
| Notebook navigation O | Header opens /classroom, overflow opens manager | Manager lists local pages and notebooks | Label predicts wrong destination | Route Notebooks to manager | P1 |
| Account and classroom O/R | Guest menu, demo, teacher/student entry | Separate advanced workflows | SMART ZERO, Smart Zero and DSA Notebook coexist | Name classroom explicitly, align Help | P2 |
| Notebook actions O/R | New, rename, local management, PNG/JSON, share | Useful portability | Trace JSON and workspace JSON have different purposes | Label scope and recovery use | P2 |
| Page drawer O | Add, rename, reorder, duplicate, delete controls | Space for alternative solutions | Stale count and inconsistent return label | Derive title and preview from active page ID | P1 |
| Drawing O | Rectangle, diamond, ellipse, arrow, line, pen, text, eraser shortcuts tried | Free explanation beside semantic nodes | Style panel competes with semantic editing | Prioritize selected object actions | P1 |
| Navigation and history O/R | Zoom ±, undo/redo on drawing, hand, space-pan, lock | Familiar editor conventions | Scope of undo unclear across histories | Name next undo action | P1 |
| Advanced canvas O/R | More tools, frames, image, embed, laser, lasso, fill, Mermaid, shape conversion | Secondary placement | Generic Help doesn't explain DSA | Add local selection tips | P3 |
| Library and context menu O | Empty library, clipboard, grid, snap, zen, selection | Keeps drawing options together | Two places suggest reusable components | Link library empty state to Insert | P3 |
| Insert O | Blank CTA and persistent +, tabs and filtered results | Trie finds structure and node, xyz gives empty feedback | Persistent pointer/variable outside filtering | Separate quick actions visually | P2 |
| Blocks O/R | List node drag produced list_node_9 via MCP, also cells, tree/trie nodes, vertex, null and ports | Flexible partial models | Free nodes can be missing from structure-only inspection | Include node count and connection hints | P1 |
| Patterns O/R | Two Pointers, Binary Search, Sliding Window, Reverse List, Fast & Slow, BFS + Visited | Search supplied values and live expressions together | Replaces prior semantic state by default | Open populated-board starter on new page | P0 |
| Arrays and strings O | Indexed scalar cells, character arrays for strings | Index and value visually distinct | Character input needs decomposition in tested workflow | Accept pasted characters in existing initializer | P2 |
| Cell toolbar O/R | Selection exposes Edit, + Cell, + Ptr, highlight, more | Index identifies exact target | Competes with native styling panel | Move direct value edit to first focus | P1 |
| Singly, doubly and circular lists O/R | Head, links, null and reverse, variants in palette | Node IDs survive reversal | Bulk reverse hides transient links | Use existing trace for one-link practice | P2 |
| Stack and queue O | LIFO and FIFO, top marker, underflow error | Inspectable operations | Queue dropped below graph viewport | Fit related objects together | P1 |
| Tree and BST O | Variant, search and traversal data | Readable six-node hierarchy | Active recursive frame visually separate | Highlight matching node on frame focus | P2 |
| Trie O | Palette built branching letter nodes and terminal marks | Clear shared prefixes | Inspector reported 8 nodes and 0 structures | Describe assembled and free representations | P2 |
| Graph O | Directed vertices, edges and highlights | Can add cycle in place | Pale intersecting edges | Emphasize active direction and endpoint | P1 |
| DP O | Labelled, resizable, individually writable cells | Small prefix grid works | Large grid loses headers and result | Focus region and keep coordinates visible | P1 |
| HashMap and HashSet O/R | Put, lookup, delete, membership variant | Lookup returned found=true for zero | No explicit tie to current character in our run | Highlight touched key with cursor | P2 |
| Recursion O | Push and pop frames | Order legible | Empty input adds fictitious frame | Distinguish omitted from empty | P0 |
| Pointers O/R | Named positions, direct stepping, null, rebinding | Rejected index 6 for length 6 | Modified arrows can be intercepted | Scope keys to focused object | P1 |
| Sliding windows O | Dashed inclusive span plus size | Easy to compare neighboring spans | Caption repeats range below cells | Keep length, strengthen endpoints | P2 |
| Variables and formulas O | fx Live evaluated count = 2+3 as 5 | Live midpoint saves arithmetic | fx hides much of product | Label on hover and first selection | P1 |
| Checks and comparisons O/R | Boolean watches, highlight and comparison operations | Text accompanies color | Normal search miss shown as FAIL | Separate goal from invariant | P1 |
| Code O | Presets, custom snippet, manual line choice | No compiler required | Unrelated default line recorded | Require deliberate binding | P0 |
| Trace O/R | + Step, restore, playback, scrub, Copy MD, JSON, clear | Pointer values readable per step | Spans unrelated work, single code context | Scope to attempt and version code | P0 |
| Lessons O/R | Explanation, changes, previous/next, replay, pause, dots, reset, hide/restore | Self-paced navigation | Small targets and separate pause concepts | Expand hit areas, clarify scope | P1 |
| MCP and pause O | HTTP and STDIO instructions, live counts, edits toggle | Live agent can inspect manual work | Paused client diverges from server | Enforce edit pause at authority | P0 |
| Hints O | Bridge modal returns state-specific question | Uses actual midpoint | Gives away update and obscures board | Reveal clue progressively in place | P1 |
| Inspector O | Session, action log, state JSON | Useful for diagnosing state | Close covered by + | Reserve rail space | P1 |

## C. UI/UX findings and reproduction

The most successful visual hierarchy is the [basic search](docs/audit/binary.png). The blue tag, arrow, dark value and smaller index answer different questions. The dotted canvas and generous cell spacing allow annotations. Keep those choices. The friction begins when panels, toolbars and lesson controls each assume they own the same space. I used the user's Figma and Canva benchmarks as interaction criteria — predictable destinations, selection-specific controls, visible recovery and short paths for experts.

| ID · severity | Location and reproduction | Observed result and student impact | Recommended fix and acceptance check |
|---|---|---|---|
| 01 · P0 | fx → Live, add count = 2+3, record, Insert → Patterns → Binary Search | count disappears without a decision. [Trace](docs/audit/trace.png) retains the old attempt. State engine clears structures, nodes, edges, pointers, variables, windows, highlights and comparisons unless clearExisting is false. | Default populated pages to a new page. Offer explicit replace with undo. Verify old cells, notes, links and trace after return. Simply disabling clear risks ID collisions. |
| 02 · P0 | Open Code on scratch work, load Binary Search, record and export JSON | [Code](docs/audit/play.png) shows Two Sum II. Export included left/right sum code and the unrelated first step. A student can study an invalid explanation. | Start unbound, bind preset to attempt, version code on edits. Export only linked lines. Verify switching presets cannot rewrite prior explanations. |
| 03 · P0 | [AI modal](docs/audit/ai.png) → Pause AI canvas edits, check toggle, MCP update nums[0] from 3 to 1, get_array | Server returned 1. [Paused board](docs/audit/paused.png) still displayed 3. Hook skips incoming dsa_state_update. Student and tutor can reason from different inputs. | Reject remote mutations while paused, permit reads and local edits. On resume reconcile versions explicitly. Test with two clients and a local edit. |
| 04 · P0 | create_call_stack with frames=[] then pop, or push four visits | Pop returned dfs(root). [Four visits show depth five](docs/audit/tree.png). The base case is wrong. | Preserve explicit empty list. Keep demo frames in sample insertion. Verify depth 0 and empty pop, then 4 after four pushes. |
| 05 · P1 | [Start](docs/audit/start.png) → Notebooks, then compare ⋯ → Manage notebooks | First path lands on [classroom promotion](docs/audit/notebooks.png) with no immediate list. Two clicks through overflow find the local notebook. | Give the manager the one-click route. Keep classroom as a labelled destination. |
| 06 · P1 | Open Pages after search, add Page 2, draw rectangle and insert Trie, visit classroom then reopen / | [Page 1 initially says 0 items](docs/audit/pages.png), then 37 after Add. [Page 2 trie](docs/audit/trie.png) returns with [Page 1 label](docs/audit/return.png) and [drawer](docs/audit/returnPages.png). Wrong-page editing risk. | Bind active index, title and canvas to the same restored page ID before enabling edits. Verify reload and duplication. |
| 07 · P1 | Select nums[4] with [lesson open](docs/audit/lesson.png) | Left style panel hides the beginning of the array. The toolbar correctly identifies the index but the drawing settings occupy more space. | Collapse generic formatting for semantic selection. Keep formatting accessible via More. Verify first and last values stay visible. |
| 08 · P1 | Open fx → Code on search and resize to [768×1024](docs/audit/tablet.png) or [390×844](docs/audit/phone.png) | Code covers cells and pointer context. On phone the lesson restore control competes with drawing controls. | Use a resizable bottom sheet on narrow screens. Fit selected range into remaining area and retain manual pan. |
| 09 · P1 | ⋯ → Developer inspector, click × at desktop size | [Insert covers close](docs/audit/inspector.png). Playwright reported intercepted pointer events. Focusing close and pressing Enter worked. | Reserve the right rail inset for every panel. Test pointer hit at button center with palette closed and open. |
| 10 · P1 | Load [Binary Search](docs/audit/pattern.png), inspect found before moving | Large red FAIL at a valid first midpoint implies a mistake. Found is a termination goal. | Use “Searching” and “Found” for that predicate. Retain FAIL for actual violated invariants. |
| 11 · P1 | AI connected → Hint without spoiling | Helpful 19 vs 25 comparison also names the exact low update. Modal blurs the evidence behind setup JSON. | Lead with “Which values can you rule out?” Keep configuration behind Setup. Reveal update only on request. |
| 12 · P1 | Draw a [diamond dependency graph and queue](docs/audit/graph.png), then add [back edge](docs/audit/cycle.png) | Queue contents fall below the fold. Pale crossing arrows demand visual tracing even at four nodes. | Fit graph and frontier together. Highlight outgoing edges on focus and increase arrow contrast. |
| 13 · P1 | Resize [6×4](docs/audit/dp.png) to [24×32](docs/audit/large.png) | Bottom-right answer outside view. Floating chrome covers cells. Uniform zeroes compete with computed entries. | Keep active row/column labels in view and distinguish unset from real zero. Test pan to last cell and return. |
| 14 · P2 | Open lesson with two steps, inspect step dots | Source sizes inactive dots at 8×8 and active at 16×8. Precision burden grows with step count. | Give each a 24×24 hit area or sufficient spacing, with visible keyboard focus. Keep Previous and Next. |
| 15 · P2 | Compare [dragged node](docs/audit/blocks.png) with list_structures and inspector | A learner can see a tree while a structure-only client sees none. Generated item counts also exaggerate complexity. | Report free nodes separately, with a root summary and a link to full state. |
| 16 · P1 | Source review of lesson and pointer key handlers | Alt+arrows overlap browser history. Pointer capture checks arrows without excluding modifiers. Either action can surprise a student. | Apply focus rules in F. Test browser Back and text selection with a pointer selected. |

**Accessibility and motion.** The dot recommendation uses [WCAG 2.2 target size and exceptions](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) as a design target, not a conformance finding. Index labels and gray help copy are harder to scan than cell values. Test increased zoom, high contrast and keyboard-only recovery. Expose the selected value, index and change as a concise accessible description. In the classroom route, animated lettering briefly showed changing characters. Keep notebook navigation stable and respect reduced motion. No timing benchmark supports a performance claim. The 768-cell case rendered a visible grid without a crash in this run. Measure input-to-paint and dropped frames separately before optimizing the renderer.

## D. Seven real problem attempts

These are LeetCode problem identifiers with custom inputs. Each run used the live HTTP server and a visible browser scene. The expected answers below follow from the stated reasoning. The interface supplied structure state, not a correctness grade. Hardness here describes the problem, not a benchmark of the renderer. During these sequential runs I removed structures between exercises and left the lesson hidden. Its “Show lesson (2/2)” pill continued across unrelated work.

### Easy · 704 Binary Search

Find 9 in [-1,0,3,5,9,12]. I placed mid at 2, discarded values through 3, then placed it at 4. [Index 4 points to 9](docs/audit/binary.png). Moving to 6 returned INDEX_OUT_OF_BOUNDS and valid range 0..5. I selected the matching cell, created a lesson, added a Match step, tried Previous, Next, Replay, Pause and hide. The explicit operations argument is a log. Adding a highlight description did not advance the state version. A tutor should perform the operation before capturing the step.

**Judgment** — Stronger than paper for checking indices and revisiting a comparison. The second step's prose was clear, but generic formatting covered evidence. In a separate starter run, stepping low from 0 to 1 recorded both values and preserved midpoint 3. The red goal and unrelated code undermine an otherwise useful beginner example. Fix 02, 07 and 10.

### Easy · 206 Reverse Linked List

Reverse 1→2→3→4→5 without losing nodes. Predict the old tail becomes head. Created the list and called linked_list_reverse three times, inspecting get_linked_list after each. Head IDs ended in 5, 1, 5. The [reversed scene](docs/audit/list.png) shows 5→4→3→2→1→null and a distinct head. Reversing twice was a cheap recovery exercise.

**Judgment** — Satisfying identity check and readable five-node result. A beginner still needs paper to explain where the suffix lives during the first rewrite if using only bulk reverse. Offer a teaching prompt to mark prev, curr and saved next with existing pointers before revealing the finished list. Long chains were not measured.

### Easy · 20 Valid Parentheses

Decide if ([]) closes in reverse order. Used a character array and stack initialized with (, pushed [, then popped for ] and ). Both matched. A deliberate extra pop returned STACK_UNDERFLOW. The correct input is valid. [Top is highlighted](docs/audit/stack.png) and both structures fit at desktop height.

**Judgment** — Better than crossing out symbols for showing nesting. The current closer was implicit, so a student still has to coordinate two positions. Pair the index pointer with top. An invalid extra closer should become a visible mismatch, and an accidental pop should be recoverable from a prior snapshot.

### Medium · 3 Longest Substring Without Repeating Characters

For abcabcbb, track the longest contiguous distinct interval. Created a character array and replaced inclusive windows over 0..2, 0..3, 1..3, 2..4, 3..5, 5..6 and 7..7. [Duplicate a](docs/audit/window0.png) forces the [left boundary to 1](docs/audit/window1.png). The last single-cell interval was returned as 7..7. Best valid length is 3. Four characters cannot all differ with only three distinct letters. Separately checked that a map entry for a at index 0 survives lookup as found, then deleted it.

**Judgment** — Adjacent states communicate shrinking well. Recreating the range each time was slow in this test. Use the available pointer-bound window and last-seen map together in the starter. Let a learner replay the first invalid expansion. The range alone cannot tell them why it is invalid.

### Medium · 230 Kth Smallest Element in a BST

Find k=3 in the BST inserted as 5,3,6,2,4,1. Follow left children with visit(5), visit(3), visit(2), visit(1). Reading back in order gives 1,2,3,4,5,6, so the third visit is **3**. get_tree confirmed the traversal. [The tree and frames](docs/audit/tree.png) fit side by side. The frame count was one too high. I repeated explicit empty construction separately and popped the extra root frame.

**Judgment** — The topology helps, but paper is more trustworthy for recursion until 04 is fixed. Distinguish entry from inorder visit. Let students mark the visit count and pop back toward 3 before exposing the traversal. I checked the answer from traversal data, not a complete animated unwind.

### Medium · 207 Course Schedule

Can courses 0–3 finish given 0→1, 0→2, 1→3, 2→3? With arrows meaning prerequisite to dependent, the indegrees are 0,1,1,2. Enqueued 0, released 1 and 2, then released 3 only after both predecessors. MCP dequeued 0,1,2,3. All four finish. Added 3→0. Now all indegrees are positive and 0→1→3→0 is a cycle, so the answer flips. Verified the returned edge and [changed scene](docs/audit/cycle.png). Indegrees and cycle conclusion were manual.

**Judgment** — Changing one edge is easier than redrawing. Comparing [the frontier](docs/audit/graph.png) with the edges is harder than a compact paper sketch. Keep the queue in view and highlight the affected incoming count. Removing the extra edge would restore the original example. I did not test that recovery command.

### Hard · 72 Edit Distance

Convert horse to ros with unit insert, delete and substitute costs. Initialized empty-prefix boundaries 0..5 and 0..3. The local driver computed each interior minimum from above + 1, left + 1 and diagonal + mismatch, then sent 15 individual dp_set_cell writes. The last row was 5,4,4,3. [Rendered answer](docs/audit/dp.png) and get_dp_table after resizing both gave 3 at (5,3). A witness is horse → rorse → rose → ros. This verifies state transport and presentation. The app did not derive the recurrence.

**Judgment** — Small grid is useful for correcting a cell without erasing adjacent work. The scene gives no automatic account of which predecessor won in this workflow. Resizing to [24×32](docs/audit/large.png) retained the old answer but made global reading impractical. This was a size stress case, not a second DP solution. Prefer a local three-neighbor view with selectable coordinates over shrinking all labels. Test one deliberate wrong diagonal and recovery through step restore before recommending it for long study sessions.

## E. Research and tightly scoped additions

Public product documentation informed the comparisons below. These are design inferences, not head-to-head usability tests.

| Reference | Relevant behavior | Implication for this notebook |
|---|---|---|
| [Python Tutor](https://pythontutor.com/) | Shows execution state including references and stack frames | Students can reasonably expect a highlighted line to describe the displayed state. Label manual links and omit unbound lines. |
| [VisuAlgo](https://visualgo.net/en) | Combines visualizations and training questions | Ask one prediction at the current state. Avoid a separate quiz destination. |
| [Jupyter](https://docs.jupyter.org/en/latest/what_is_jupyter.html) | Treats interactive computation as notebook work | Preserve the explanation, input and output together on reopen and export. |
| [LeetCode Explore](https://leetcode.com/explore/) | Organizes material into study collections | Let students bring a problem ID and return to their own attempt. A new problem catalogue would duplicate the discovery task. |

Only the following additions warrant exploration after the correctness fixes. Other recommendations refine existing controls. Complexity is relative engineering scope.

| Candidate and priority | Student problem and fit | Operation and integration | Learning test | Complexity and drawback |
|---|---|---|---|---|
| **Try another input** · P1 | Fear of overwriting a run discourages experimentation. Uses the existing roughbook pages. | From a trace checkpoint duplicate the current page with semantic IDs remapped, annotations and code binding intact. Change one input. On return, show the first differing pointer or value using lesson diffs. | Can a student explain why adding edge 3→0 changes the result and recover both attempts? | High. Snapshot size and stale references. Start with two pages and a shared origin, no branch manager. |
| **Predict before reveal** · P2 | Immediate answers encourage passive stepping. Fits Socratic hints and replay. | On a lesson step optionally ask “Where will low move?” Student selects a cell or skips. Next reveals the actual change and one explanation. Keep guesses separate from canonical edits. | Can the learner transfer the update rule to a new array without opening a hint? | Medium. More clicks and ambiguous answers. Opt in, no scores, accept multiple valid choices or leave open-ended. |
| **Inspect dependencies** · P2 | A final DP value conceals its causes. Fits manual highlights and trace. | Select a DP cell, mark up to three predecessors and attach a short reason to + Step. Replay shows input values and the student's chosen transition. | Can a learner locate the first incorrect cell and explain a tie? | Medium. Extra marks obscure grids. Show only on focus and never assume a universal recurrence. |

**Return-use hypothesis.** A saved attempt with one unresolved question gives a student a reason to return. Test with beginners and experienced students separately. Ask each to start a search unaided, recover a deliberately bad move, revisit the next day, explain the first divergence and solve a new input. Record time to first meaningful edit, recoveries without help, wrong-page edits and successful explanations. Compare against paper on the same tasks with order counterbalanced. No improvement is assumed.

## F. Shortcuts and interaction design

| Focus | Proposed behavior | Guardrail |
|---|---|---|
| Canvas | Retain V select, H pan, Space-drag, R rectangle, A arrow, P pen, T text and current zoom controls | Preserve native editor bindings and browser zoom. |
| Insert | Focus search on open. Up/Down choose, Enter inserts at visible center, Escape closes and returns focus | Show destination before replacing anything. Keep click and drag equally usable. |
| Selected pointer | Retain plain Left/Right to step, announce index and value | Ignore modifiers, text editors, selects, sliders and composing input. At boundaries explain available null behavior. |
| Selected cell | Enter edits in place, Enter commits, Escape cancels, Tab moves within an explicit edit sequence | Keep arrow-key text navigation. Invalid input keeps draft and last valid state. |
| Focused lesson or trace | Left/Right move one step, Home/End jump, Space toggles playback only on player | Retire global Alt+Left/Right. Buttons retain native Enter/Space. Never move a selected pointer underneath. |
| Editing history | Ctrl/Cmd+Z and platform redo convention for last edit, with action name in UI | Distinguish navigation from edits. Capture multi-cell changes once. Confirm before replacing an edited checkpoint. |
| Overlay | Escape dismisses topmost layer and restores trigger focus | Close editor before panel, panel before changing selection. |

Keep a single selection toolbar. Dragging a node port should preview valid endpoints and cancel cleanly on Escape. Offer the same destinations via keyboard-selectable list. Restrict bulk value operations to compatible cells. Mixed selections should move together with attached labels and links. Provide “Fit selection” next to zoom for large grids. Avoid global single-letter DSA shortcuts competing with drawing. Implement any new handlers with the mounted app's ownerDocument and ownerWindow.

## G. Changes implemented and verification

- **Only production change** — [LearningSessionCard.tsx](codenora-app/src/dsa-mcp/LearningSessionCard.tsx) removes a matching leading step number when composing navigation dot titles and accessible names. Before, the browser reported “Step 1: Step 1: Setup”. The model's original title and lesson content remain intact. Other titles retain their wording. No features removed.
- [Lesson UI tests](tests/mcp/dsa-palette-and-lesson-ui.test.tsx) assert “Step 1: Intro” and “Go to step 2: Scan index 1” for prefixed titles. The UI suite passed. Browser evidence above documents the original duplication. Post-change verification was automated.
- Added this report and [26 browser captures](docs/audit/). No generated demo assets or application dependencies added. Test scripts and Python environment were temporary outside the project. Existing working edits were retained.
- Ran `node_modules/.bin/vitest run tests/mcp tests/shell tests/whiteboard`. Initial sandbox run hit socket-related integration limits. Loopback-enabled rerun completed **165 passed, 4 failed, 19 files total**. The four failures in [challenger-m5-stress.test.tsx](tests/shell/challenger-m5-stress.test.tsx) were two expected persona names reading null and missing auth-portal and mock-student-space elements. Treat as unresolved storage and routing checks. No clean-baseline comparison established cause. No full build or monorepo typecheck claimed.
- Kept both Insert entry points. The labelled blank-state control teaches the action and the compact rail survives after insertion. Likewise, lesson navigation, edit undo and trace restore have different purposes. Consolidating or removing them requires explicit recovery semantics.

## H. Prioritized roadmap

| Order | Scope | Release check |
|---|---|---|
| **P0 — Critical** | 01 protect existing work, 03 enforce remote pause, 04 correct empty stack, 02 isolate trace and code | Load all six starters on a populated page without losing work. Verify paused remote write rejection and matching versions on resume. Test empty stack. Export two attempts without cross-contamination. |
| **P1 — High** | 05–13 navigation, restore identity, panels, feedback and legibility, 16 keyboard scope. Investigate four shell failures before relying on account flows. | Reopen page two correctly. Complete search with lesson and code at all three widths. Reach inspector close by pointer and keyboard. Follow queue and graph together. Read last DP cell with coordinates. Then pilot alternate inputs. |
| **P2 — Medium** | 14–15 accessible navigation and representation clarity, inline editing, contextual hints, prediction and dependency experiments | Conduct transfer and recovery tasks in E. Keep additions only if students can explain more with manageable setup. |
| **P3 — Low** | Align naming, Help, library cross-links, spacing, inactive labels and tool counts | First-time users can distinguish drawing assets, DSA objects, classroom and saved notebooks without a tour. |

**Stop point** — No redesign, new learning feature, transport change or state migration was implemented. The first development decision is how a populated page should handle a starter. The least surprising default is a fresh page with an immediate route back.

## Implementation follow-up

The audit above records the original build. This follow-up supersedes its stop point and proposed sequencing. The primary destination is the DSA notebook. Classroom remains accessible through the workspace menu and its existing route.

- **Page safety (01, 06).** The palette and drop path open starters on a fresh page when the current page has work. The engine refuses implicit replacement. Notebook pages now store semantic state, duplicate live state, and restore the selected page by ID. Page changes load the drawing and semantic projection together. This matters because projecting the incoming drawing first was interpreted as a deletion or value edit on the outgoing page.
- **Trust (02–04).** Code starts unbound. A recorded step carries its chosen snippet and line, so unrelated code is omitted from export. The hub rejects external writes on paused pages, including through explicit targeting. The browser continues to receive local edits. Explicit empty stacks start at zero.
- **Daily use (05, 07–11, 14, 16).** Notebooks opens the manager. Selection of a semantic object suppresses generic shape formatting. The inspector clears the insert rail. Search goals use Searching and Found, while user-defined checks retain PASS and FAIL. Lessons use focused arrow keys and larger step targets. Narrow layouts move panels away from the top of the canvas. The first binary-search hint asks which indices are impossible without giving the update.
- **Mixed pages.** The browser pass exposed a list covering a stack on a mixed board. Automatic placement now reserves existing node bounds. Clipped click insertions bring the new object into view. Manually placed objects can still overlap.
- **History decision.** Keep drawing undo separate from instructional navigation. Aim for a shared checkpoint model before adding more trace or lesson capabilities. Manual traces remain page-scoped in memory. Duplicate Page copies the working state, not the lesson or trace history. Native code objects, cross-attempt diffs, quizzes and dependency widgets are deferred.

### Real-agent checks

I ran five Claude CLI sessions with only the local notebook MCP server and disposable inputs. The first used the full profile to create an array, move a pointer and read it back. Four used the optional core profile for midpoint highlighting, an empty recursive stack followed by a push, linked-list reversal and a DP cell update. Each reached a result and read it back. Claude omitted frames on its first stack call, then supplied an explicit empty array. The list run initially used the wrong ID field and recovered after looking up the schema. The DP run retried after a missing-structure error during development and supplied the value as the string “7”. These are qualitative observations, not evidence of improved model accuracy. No Gemini run was made.

The default HTTP and STDIO contracts keep all 88 tools. The [compact profile](docs/MCP_SETUP.md) advertises 32 and exposes specialized schemas on demand. Explicit review of a larger agent sample should precede a default change.

### Regression evidence

- The TypeScript no-emit check passed with an increased Node heap. The MCP bundle built. The MCP, shell and whiteboard run passed 169 of 173 tests. The same four existing classroom stress tests described in G remain unresolved.
- Chromium checked all six starters, the 13 structure entries, local management, manual trace export with and without code, playback, lesson navigation, inspector close, MCP pause and narrow layouts. A copy retained 99 while its source kept 3. After six starters the original page still matched its earlier state. Paused MCP updates returned AI_WRITES_PAUSED. These browser runs used a separate scripted client, not the Claude sessions.
- The original coverage limits remain for signed-in and third-party workflows, other browsers, physical touch devices and exhaustive menu permutations. Page snapshots use local notebook storage and remain subject to its quota.
- After the last viewport adjustment, the type check and 30 focused regression tests passed. Chromium confirmed the [new stack](docs/audit/after/nb-mixedfinal.png) is clear of the lower controls and the [edited copy](docs/audit/after/nb-copyfinal.png) retained 99 through reload. The viewport prioritizes the inserted object, so other content can still require panning. Additional captures show [cell selection](docs/audit/after/nb-select.png), [phone code](docs/audit/after/nb-phonefinal.png), [phone lesson](docs/audit/after/nb-lessonmobile.png) and [dismissed lesson](docs/audit/after/nb-hidden.png).
