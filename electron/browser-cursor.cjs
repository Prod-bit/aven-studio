// Clean animated AI cursor & target highlight overlay injected into integrated WebContentsView pages.
function cursorScript({ x, y, rect, label = 'Aven', click = false }) {
  return `(() => {
    const ID = '__aven_ai_cursor_root';
    let root = document.getElementById(ID);
    if (!root) {
      root = document.createElement('div');
      root.id = ID;
      root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;overflow:hidden;';
      root.innerHTML = \`
        <style>
          @keyframes __aven_ripple {
            0% { transform: translate(-50%,-50%) scale(0.35); opacity: 0.9; }
            100% { transform: translate(-50%,-50%) scale(2.4); opacity: 0; }
          }
          #__aven_ai_focus {
            position: fixed;
            border-radius: 8px;
            border: 1.5px solid rgba(129, 140, 248, 0.85);
            background: rgba(129, 140, 248, 0.08);
            box-shadow: 0 0 0 3px rgba(129, 140, 248, 0.16);
            transition: all 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s ease;
            opacity: 0;
          }
          #__aven_ai_ptr {
            position: fixed;
            top: 0;
            left: 0;
            display: flex;
            align-items: flex-start;
            gap: 4px;
            will-change: transform, opacity;
            transition: transform 0.36s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease;
            filter: drop-shadow(0 4px 12px rgba(0, 0, 0, 0.36));
          }
          #__aven_ai_tag {
            margin-top: 14px;
            margin-left: -4px;
            padding: 3px 8px;
            border-radius: 99px;
            background: rgba(24, 25, 31, 0.92);
            border: 1px solid rgba(255, 255, 255, 0.18);
            color: #f4f4f8;
            font: 550 11px/1.2 -apple-system, BlinkMacSystemFont, Inter, sans-serif;
            letter-spacing: -0.01em;
            white-space: nowrap;
            backdrop-filter: blur(10px);
          }
        </style>
        <div id="__aven_ai_focus"></div>
        <div id="__aven_ai_ptr" style="transform:translate(${Math.round(x)}px,${Math.round(y)}px);opacity:0;">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M4.5 3.2L19.4 10.7L12.7 12.8L10.3 19.5L4.5 3.2Z" fill="#18191f" stroke="#ffffff" stroke-width="1.7" stroke-linejoin="round"/>
          </svg>
          <span id="__aven_ai_tag">Aven</span>
        </div>
      \`;
      (document.body || document.documentElement).appendChild(root);
    }
    const ptr = document.getElementById('__aven_ai_ptr');
    const tag = document.getElementById('__aven_ai_tag');
    const focus = document.getElementById('__aven_ai_focus');
    if (tag) tag.textContent = ${JSON.stringify(label)};
    if (ptr) {
      ptr.style.opacity = '1';
      requestAnimationFrame(() => {
        ptr.style.transform = 'translate(${Math.round(x)}px, ${Math.round(y)}px)';
      });
    }
    if (focus) {
      const r = ${JSON.stringify(rect || null)};
      if (r && r.width > 0 && r.height > 0) {
        focus.style.left = (r.left - 3) + 'px';
        focus.style.top = (r.top - 3) + 'px';
        focus.style.width = (r.width + 6) + 'px';
        focus.style.height = (r.height + 6) + 'px';
        focus.style.opacity = '1';
      } else {
        focus.style.opacity = '0';
      }
    }
    if (${Boolean(click)}) {
      const ripple = document.createElement('div');
      ripple.style.cssText = 'position:fixed;left:${Math.round(x)}px;top:${Math.round(y)}px;width:24px;height:24px;border-radius:50%;border:2px solid rgba(129,140,248,0.95);background:rgba(129,140,248,0.22);animation:__aven_ripple 0.55s cubic-bezier(0.22,1,0.36,1) forwards;';
      root.appendChild(ripple);
      setTimeout(() => ripple.remove(), 600);
    }
    clearTimeout(window.__avenCursorHideTimer);
    window.__avenCursorHideTimer = setTimeout(() => {
      if (focus) focus.style.opacity = '0';
      if (ptr) ptr.style.opacity = '0.35';
    }, 2200);
  })()`;
}

module.exports = { cursorScript };
