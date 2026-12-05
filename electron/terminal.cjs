const pty = require('node-pty');
module.exports = function ({ ipcMain, app, projects, emit }) {
  const sessions = new Map();
  const get = id => { const s = sessions.get(id); if (!s) throw Error('Terminal fermé'); return s; };
  ipcMain.handle('pty:open', (_e, input) => {
    const projectId = typeof input === 'string' ? input : input?.projectId;
    const id = typeof input === 'string' ? input : input?.sessionId;
    if (typeof id !== 'string' || !id || id.length > 200) throw Error('Identifiant de terminal invalide');
    const project = projects().find(p => p.id === projectId); if (!project) throw Error('Sélectionnez un projet');
    if (sessions.has(id)) { const s = get(id); if (s.projectId !== projectId) throw Error('Ce terminal appartient à un autre projet'); return { buffer: s.buffer }; }
    const windows = process.platform === 'win32';
    const child = pty.spawn(windows ? (process.env.ComSpec || 'cmd.exe') : (process.env.SHELL || '/bin/zsh'), windows ? [] : ['-l'], { name:'xterm-256color', cols:80, rows:24, cwd:project.path, env:{...process.env, TERM:'xterm-256color'} });
    const session = { child, projectId, buffer:'', startedAt:Date.now() }; sessions.set(id, session);
    child.onData(data => { session.buffer = (session.buffer + data).slice(-200000); emit('pty:data', {id, data}); });
    child.onExit(({exitCode}) => { if (sessions.get(id) === session) sessions.delete(id); emit('pty:data', {id, data:`\r\n[Terminal fermé : ${exitCode}]\r\n`}); });
    return {buffer:''};
  });
  ipcMain.handle('pty:write', (_e,id,data) => { if (typeof data !== 'string' || data.length > 100000) throw Error('Entrée invalide'); get(id).child.write(data); });
  ipcMain.handle('pty:resize', (_e,id,cols,rows) => { if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 2 || rows < 1 || cols > 500 || rows > 300) return; get(id).child.resize(cols,rows); });
  ipcMain.handle('pty:close', (_e,id) => { const s = sessions.get(id); if (!s) return; sessions.delete(id); s.child.kill(); });
  app.on('before-quit', () => { for (const s of sessions.values()) s.child.kill(); sessions.clear(); });
  return { snapshot:() => [...sessions.entries()].map(([id,s]) => ({id, projectId:s.projectId, pid:s.child.pid, startedAt:s.startedAt, bufferBytes:Buffer.byteLength(s.buffer || '')})) };
};
