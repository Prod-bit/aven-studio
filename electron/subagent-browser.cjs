const { inspectionScript } = require("./browser-inspection.cjs");
const { WebContentsView, dialog } = require("electron");
const { clickTarget } = require("./browser-actions.cjs");
const { cursorScript } = require("./browser-cursor.cjs");
const { assertOnline, searchUrl } = require("./network-policy.cjs");
class SubagentBrowser {
  constructor({ id, window, emit = () => {}, offline = () => false, searchEngine = () => 'google' }) {
    this.id = id;
    this.window = window;
    this.emit = emit;
    this.offline = offline;
    this.searchEngine = searchEngine;
    this.view = new WebContentsView({
      webPreferences: {
        partition: `persist:aven-subagent-${id}`,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    window.contentView.addChildView(this.view);
    this.view.setBounds({ x: 0, y: 0, width: 1000, height: 750 });
    this.view.setVisible(false);
    this.view.webContents.session.setPermissionRequestHandler((_w, _p, cb) =>
      cb(false),
    );
    this.view.webContents.setWindowOpenHandler(({ url }) => {
      this.navigate(url).catch(() => {});
      return { action: "deny" };
    });
    this.view.webContents.on("will-navigate", (e, url) => {
      try {
        this.url(url);
      } catch {
        e.preventDefault();
      }
    });
    for (const name of [
      "did-navigate",
      "page-title-updated",
      "did-stop-loading",
    ])
      this.view.webContents.on(name, () =>
        emit({
          id,
          url: this.view.webContents.getURL(),
          title: this.view.webContents.getTitle(),
        }),
      );
  }
  url(value) {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol))
      throw Error("Adresse HTTP ou HTTPS requise");
    assertOnline(this.offline(), url.href);
    return url.href;
  }
  async navigate(url) {
    await this.view.webContents.loadURL(this.url(url));
    return this.inspect();
  }
  eval(code) {
    return this.view.webContents.executeJavaScriptInIsolatedWorld(1100, [
      { code },
    ]);
  }
  async inspect(offset = 0) {
    offset = Math.max(0, Math.min(1000000, Number(offset) || 0));
    const out = await this.eval(
      inspectionScript({
        targetKey: "__avenTargets",
        offset,
        limit: 80,
        textLimit: 9000,
      }),
    );
    await this.eval(
      cursorScript({
        x: Math.round(500),
        y: Math.round(240),
        label: "Sous-agent · Lecture",
      }),
    ).catch(() => {});
    return out;
  }
  async call(name, args, signal) {
    if (name === "browser_navigate") return this.navigate(args.url);
    if (name === "browser_search")
      return this.navigate(searchUrl(args.query, this.searchEngine()));
    if (name === "browser_inspect") return this.inspect(args.offset);
    if (name === "browser_scroll") {
      const dir = String(args.direction || "down");
      const amt = Math.max(120, Math.min(2000, Number(args.amount) || 600));
      await this.eval(
        cursorScript({
          x: 500,
          y: dir === "up" ? 220 : 520,
          label: "Sous-agent · Défilement",
        }),
      ).catch(() => {});
      await this.eval(
        `(()=>{if(${JSON.stringify(dir)}==='top')window.scrollTo({top:0,behavior:'smooth'});else if(${JSON.stringify(dir)}==='bottom')window.scrollTo({top:document.body.scrollHeight,behavior:'smooth'});else window.scrollBy({top:${dir === "up" ? -amt : amt},behavior:'smooth'})})()`,
      );
      await new Promise((r) => setTimeout(r, 350));
      return this.inspect();
    }
    if (name === "browser_press_enter") {
      const safe = await this.eval(
        `(()=>{const e=document.activeElement;return !!e&&e.tagName==='INPUT'&&(e.type==='search'||e.getAttribute('role')==='searchbox'||e.closest('[role=search]')||/search|recherch|chercher/i.test((e.placeholder||'')+' '+(e.getAttribute('aria-label')||'')))&&!e.closest('form')?.querySelector('input[type=password],input[autocomplete^=cc-]')})()`,
      );
      if (!safe)
        throw Error(
          "Entrée autorisée uniquement dans un champ de recherche non sensible.",
        );
      this.view.webContents.sendInputEvent({
        type: "keyDown",
        keyCode: "Enter",
      });
      this.view.webContents.sendInputEvent({ type: "keyUp", keyCode: "Enter" });
      await new Promise((r) => setTimeout(r, 900));
      return "Recherche envoyée.";
    }
    if (!Number.isInteger(args.index) || args.index < 0 || args.index >= 80)
      throw Error("Index invalide");
    const rect = await this.eval(
      `(()=>{const e=window.__avenTargets?.[${args.index}];if(!e||!e.isConnected)return null;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}})()`,
    );
    if (rect)
      await this.eval(
        cursorScript({
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
          rect,
          label:
            name === "browser_click"
              ? "Sous-agent · Clic"
              : "Sous-agent · Saisie",
          click: name === "browser_click",
        }),
      ).catch(() => {});
    if (name === "browser_click")
      return clickTarget({
        evaluate: (code) => this.eval(code),
        dialog,
        window: this.window,
        targetKey: "__avenTargets",
        index: args.index,
        signal,
      });
    if (name === "browser_type") {
      if (typeof args.text !== "string" || args.text.length > 10000)
        throw Error("Texte invalide");
      return this.eval(
        `(()=>{const e=window.__avenTargets?.[${args.index}];if(!e||!e.isConnected||!['INPUT','TEXTAREA'].includes(e.tagName))throw Error('Champ introuvable : inspectez la page à nouveau.');if(e.type==='password'||e.autocomplete?.includes('cc-'))throw Error('Saisie sensible réservée à l’utilisateur.');e.focus();const p=e.tagName==='INPUT'?HTMLInputElement.prototype:HTMLTextAreaElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,${JSON.stringify(args.text)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return 'Champ renseigné.'})()`,
      );
    }
    throw Error("Outil navigateur inconnu");
  }
  show(bounds) {
    this.view.setBounds(bounds);
    this.view.setVisible(true);
  }
  hide() {
    this.view.setVisible(false);
  }
  close() {
    if (!this.view.webContents.isDestroyed()) {
      if (!this.window.isDestroyed())
        this.window.contentView.removeChildView(this.view);
      this.view.webContents.close();
    }
  }
}
module.exports = { SubagentBrowser };
