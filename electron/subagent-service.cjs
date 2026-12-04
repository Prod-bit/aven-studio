const { SubagentRuntime } = require("./subagent-runtime.cjs");
const { SubagentBrowser } = require("./subagent-browser.cjs");
module.exports = function ({
  state,
  save,
  infer,
  projectCall,
  projectTools,
  browserTools,
  iosTools = [],
  iosCall,
  iosCapture,
  canUseVision = async () => false,
  offline = () => false,
  window,
  emit,
  ipcMain,
}) {
  state.subagents ||= [];
  const browsers = new Map();
  let selected = null;
  const browserFor = (record) => {
    let b = browsers.get(record.id);
    if (!b) {
      b = new SubagentBrowser({
        id: record.id,
        window,
        offline,
        searchEngine: () => state.settings?.searchEngine || 'google',
        emit: (value) => {
          record.browserUrl = value.url;
          emit("subagents:browser", value);
        },
      });
      browsers.set(record.id, b);
    }
    return b;
  };
  const runtime = new SubagentRuntime({
    records: state.subagents,
    save,
    infer,
    emit: (value) => emit("subagents:update", value),
    createSession: async (record, signal) => {
      const vision = await canUseVision(record.model, record.tier);
      const project = state.projects.find((p) => p.id === record.projectId);
      const allowed = [
        ...browserTools.filter((t) =>
          [
            "browser_navigate",
            "browser_search",
            "browser_inspect",
            "browser_click",
            "browser_type",
            "browser_scroll",
            "browser_press_enter",
          ].includes(t.function.name) && (!offline() || t.function.name !== "browser_search"),
        ),
        ...iosTools.filter(t => t.function.name !== 'ios_screenshot' || vision),
        ...(project
          ? projectTools.filter(
              (t) =>
                (state.settings?.allowCommands || t.function.name !== "project_run_command") &&
                (!offline() || t.function.name !== "project_download_image"),
            )
          : []),
      ];
      return {
        tools: allowed,
        call: async (name, args) => {
          if (!allowed.some((t) => t.function.name === name))
            throw Error("Outil non autorisé");
          if (name === 'ios_screenshot') return {imageUrl: await iosCapture(args.udid)};
          if (name.startsWith('ios_')) return iosCall(project, name, args);
          if (name.startsWith("browser_")) {
            const browser = browserFor(record);
            if (record.browserUrl && !browser.view.webContents.getURL() && name !== 'browser_navigate' && name !== 'browser_search')
              await browser.navigate(record.browserUrl).catch(() => {});
            return browser.call(name, args, signal);
          }
          return projectCall(project, name, args, signal);
        },
      };
    },
  });
  const spawn = async ({
    parentId,
    objective,
    model,
    effort = "inherit",
    tier = "same",
  }) => {
    const parent = state.conversations.find((c) => c.id === parentId);
    if (!parent) throw Error("Conversation parente inconnue");
    return runtime.spawn({
      parentId,
      objective,
      model: model || parent.run?.model || state.model,
      projectId: parent.projectId,
      effort,
      tier,
    });
  };
  ipcMain.handle("subagents:list", () => runtime.snapshot());
  ipcMain.handle("subagents:spawn", (_e, args) => spawn(args));
  ipcMain.handle("subagents:stop", (_e, id) => runtime.stop(id));
  ipcMain.handle("subagents:resume", (_e, id) => runtime.resume(id));
  ipcMain.handle("subagents:layout", (_e, id, bounds) => {
    if (selected) browsers.get(selected)?.hide();
    selected = null;
    if (!id || !bounds) return;
    const record = state.subagents.find((r) => r.id === id);
    if (!record) return;
    const b = browserFor(record);
    if (record.browserUrl && !b.view.webContents.getURL())
      b.navigate(record.browserUrl).catch((e) =>
        emit("subagents:update", { type: "error", id, message: e.message }),
      );
    const rect = {};
    for (const key of ["x", "y", "width", "height"]) {
      if (!Number.isFinite(bounds[key])) throw Error("Dimensions invalides");
      rect[key] = Math.max(0, Math.round(bounds[key]));
    }
    b.show(rect);
    selected = id;
  });
  window.on("closed", () => {
    runtime.close().catch(() => {});
    for (const b of browsers.values()) b.close();
  });
  return {
    runtime,
    spawn,
    restore: async () => {
      await runtime.restore();
      if (state.settings?.autoResume !== false)
        for (const r of state.subagents.filter(
          (r) => r.status === "interrupted",
        ))
          await runtime.resume(r.id);
    },
  };
};
