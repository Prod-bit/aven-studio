const path = require('node:path');
const fs = require('node:fs/promises');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const exec = promisify(execFile);
const opts = { timeout: 15000, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8' };
async function git(root, args) { return exec('git', ['-C', root, ...args], opts); }
async function listChanges(projectPath) {
  const project = await fs.realpath(projectPath);
  const root = await fs.realpath((await git(project, ['rev-parse', '--show-toplevel'])).stdout.trim());
  const relative = path.relative(root, project);
  if (relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) throw Error('Projet en dehors du dépôt Git.');
  const scope = relative ? `:(literal)${relative}` : '.';
  const entries = (await git(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--', scope])).stdout.split('\0');
  const files = [];
  for (let i=0; i<entries.length && entries[i]; i++) {
    const entry = entries[i], status = entry.slice(0, 2), file = entry.slice(3);
    const previousPath = /[RC]/.test(status) ? entries[++i] : undefined;
    if (!file) continue;
    files.push({path:file,status,previousPath});
  }
  return {root,files};
}
async function fileDiff(projectPath, requested) {
  const {root, files} = await listChanges(projectPath);
  const entry = files.find(item => item.path === requested);
  if (!entry) throw Error('Ce fichier ne figure plus parmi les modifications. Actualisez la liste.');
  if (entry.status === '??') {
    const target = path.join(root, entry.path);
    const st = await fs.lstat(target);
    if (!st.isFile() || st.isSymbolicLink()) return {text:'Aperçu indisponible pour ce type de fichier.',entry};
    if (st.size > 500000) return {text:`Nouveau fichier trop volumineux pour l’aperçu (${st.size} octets).`,entry};
    const buffer = await fs.readFile(target);
    if (buffer.includes(0)) return {text:'Nouveau fichier binaire : aperçu texte indisponible.',entry};
    return {text:buffer.toString('utf8'), entry, newFile:true};
  }
  const fileArgs = [':(literal)' + entry.path, ...(entry.previousPath ? [':(literal)' + entry.previousPath] : [])];
  let hasHead = true;
  try { await git(root, ['rev-parse', '--verify', 'HEAD']); } catch { hasHead = false; }
  const args = ['diff', '--no-ext-diff', '--no-color', ...(hasHead ? ['HEAD'] : ['--cached']), '--', ...fileArgs];
  const staged = (await git(root, args)).stdout;
  const unstaged = hasHead ? '' : (await git(root, ['diff','--no-ext-diff','--no-color','--',...fileArgs])).stdout;
  return {text: staged + unstaged || 'Aucun aperçu textuel disponible pour cette modification.', entry};
}
module.exports={listChanges,fileDiff};
