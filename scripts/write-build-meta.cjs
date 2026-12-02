const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
function newestMtime(target) {
  let max = 0;
  try {
    const st = fs.statSync(target);
    max = Math.max(max, Math.floor(st.mtimeMs));
    if (st.isDirectory()) {
      for (const entry of fs.readdirSync(target)) {
        if (entry.startsWith('.')) continue;
        max = Math.max(max, newestMtime(path.join(target, entry)));
      }
    }
  } catch {}
  return max;
}

const sourceMtime = Math.max(
  newestMtime(path.join(root, 'src')),
  newestMtime(path.join(root, 'electron')),
  newestMtime(path.join(root, 'package.json'))
);

const out = path.join(root, 'dist', 'build-meta.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ workspaceDir: root, sourceMtime, builtAt: Date.now() }, null, 2));
