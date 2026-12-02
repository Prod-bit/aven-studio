# Active implementation — desktop agent workspace

Goal remains active. Do not equate compilation with installation or full completion.

Implemented in working tree, not yet installed:
- xterm + node-pty persistent terminal per project; Electron shell and PTY resize verified with /tmp/aven-pty-check.cjs.
- BrowserWindow transparent background and macOS under-window vibrancy; renderer surfaces support opacity 0. Visual effect must be checked on the actual installed app, dark and light, over another window.
- Per-generation metrics from actual response usage and timings, plus measured elapsed request duration. Missing counters display unknown. Streaming text and fragmented tool calls now supported; no loading percentage yet.

Outstanding explicit requirements:
- Independent subagent runtime contexts, cancellation, persisted state, parent delegation and result return.
- Isolated browser views per subagent and selectable right-panel list with live task state.
- Verify streamed output against real llama.cpp model and visually in app. Detailed loading status remains outstanding; never invent loading percentage.
- Visual refinement and verification including native transparency, resizing and menus.
- Build, install in /Applications, verify installed bundle equals built bundle, reopen; preserve active tasks/drafts.
- Publish source updates to GitHub with fresh remote lease. Uncommitted work includes previous UI fixes.

Current architecture has global running/aborter/server/view and must be refactored for isolation; do not simply remove the concurrency guard.

Subagent groundwork added:
- electron/subagent-runtime.cjs implements separate records, controllers, bounded concurrency, injectable inference/tool sessions, persisted tool checkpoints and interrupted outcome reconciliation. tests/subagent-runtime.cjs verifies separate contexts and synthetic sessions; not yet connected to app.
- electron/subagent-browser.cjs creates independent Chromium WebContentsViews and persistent partition per child, with inspect/search/navigate/click/type. Actual Electron isolation test tests/subagent-browser.cjs passed: separate pages, input/click, separate sessions. App integration remains required.

Service integration now exists in electron/subagent-service.cjs, initialized at app startup. Preload exposes list/spawn/stop/resume/layout and update events. Two children completed project inspection through Electron IPC with simulated inference (/tmp/aven-subagents-integration.cjs). Model requests now queue and carry per-task signals; startServer only runs within this queue. UI and parent delegation tools remain outstanding. Check stopEngine/settings context changes during child inference and runtime shutdown before completion.

SubagentsPanel.tsx now added to right-panel menu with task creation, list, status, events, stop/resume and native browser viewport. agent_delegate/agent_status tools added to parent. Build and IPC two-child integration passed; visual UI and real-model parent delegation unverified.

Real local Qwen3-Coder delegation verified using /tmp/aven-real-delegation.cjs: parent invoked child, child read temporary fact.txt, child completed with ORCHID, parent retrieved and reported ORCHID and completed; 34 streamed updates received. First output inspected wrong conversation because UI auto-created another empty conversation; second run printed all parent statuses and confirmed completion. No user project modified. Runtime unload/context setting guards now account for active children and in-flight inference; parent cannot conclude while children run.
