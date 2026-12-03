const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execFileAsync = promisify(execFile);
const { readInference } = require('./inference-stream.cjs');
const prefix = 'lmstudio::';
const toRef = key => prefix + encodeURIComponent(key);
const fromRef = ref => typeof ref === 'string' && ref.startsWith(prefix) ? decodeURIComponent(ref.slice(prefix.length)) : null;

function createLMStudio({ home, notify }) {
  const cli = path.join(home, '.lmstudio', 'bin', 'lms');
  let catalog = new Map();
  async function command(args, options = {}) {
    try { return (await execFileAsync(cli, args, { timeout: 8000, maxBuffer: 2 * 1024 * 1024, ...options })).stdout; }
    catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  }
  async function list() {
    try {
      await fs.access(cli);
      const entries = JSON.parse(await command(['ls', '--json']) || '[]');
      const models = entries.filter(m => m.type === 'llm' && m.modelKey && m.format !== 'gguf').map(m => ({
        name: m.displayName || m.modelKey, path: toRef(m.modelKey), size: Number(m.sizeBytes) || 0,
        owned: false, localService: 'LM Studio / Bionic', format: m.format === 'safetensors' ? 'MLX' : m.format,
        vision: !!m.vision, contextLimit: Number(m.maxContextLength) || 0,
      }));
      catalog = new Map(models.map(m => [m.path, m]));
      return models;
    } catch { return []; }
  }
  async function infer({ ref, messages, tools, signal, onProgress }) {
    const key = fromRef(ref);
    if (!key) throw Error('Modèle LM Studio invalide.');
    const available = await list();
    if (!available.some(m => m.path === ref)) throw Object.assign(Error('Modèle LM Studio introuvable. Actualisez la bibliothèque.'), { permanent: true });
    notify('Connexion au moteur local LM Studio…');
    let status = JSON.parse(await command(['server', 'status', '--json']) || '{}');
    if (!status.running) {
      await command(['server', 'start', '--bind', '127.0.0.1', '--port', '1234'], { timeout: 30000, signal });
      status = JSON.parse(await command(['server', 'status', '--json']) || '{}');
    }
    if (!status.running || !Number.isInteger(status.port) || status.port < 1 || status.port > 65535) throw Object.assign(Error('Impossible de démarrer le serveur local LM Studio.'), { permanent: true });
    let loaded = JSON.parse(await command(['ps', '--json']) || '[]').find(m => m.modelKey === key);
    let identifier = loaded?.identifier || key;
    if (!loaded) {
      notify('Chargement du modèle dans LM Studio…');
      await new Promise((resolve, reject) => {
        const child = spawn(cli, ['load', key, '--yes'], { stdio: ['ignore', 'pipe', 'pipe'], signal });
        let output = '', lastPercent = -1;
        const consume = chunk => {
          const part = chunk.toString(); output = (output + part).slice(-6000);
          const matches = [...part.matchAll(/\b(\d{1,3})%/g)];
          if (matches.length) { const n = Math.min(100, Number(matches.at(-1)[1])); if (n !== lastPercent) { lastPercent = n; notify(`Chargement du modèle · ${n}%`); } }
        };
        child.stdout.on('data', consume); child.stderr.on('data', consume);
        child.on('error', reject); child.on('close', code => code === 0 ? resolve() : reject(Object.assign(Error('Chargement LM Studio impossible : ' + output.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r/g, ' ').slice(-400)), { permanent: true })));
      });
      loaded = JSON.parse(await command(['ps', '--json']) || '[]').find(m => m.modelKey === key);
      identifier = loaded?.identifier || key;
    }
    if (loaded?.contextLength && catalog.has(ref)) catalog.get(ref).activeContext = loaded.contextLength;
    notify('Modèle chargé · préparation de la réponse…');
    const response = await fetch(`http://127.0.0.1:${status.port}/v1/chat/completions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: identifier, messages, tools, stream: true, stream_options: { include_usage: true } }), signal,
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 400);
      throw Object.assign(Error(response.status === 401 ? 'Le serveur LM Studio exige une authentification. Désactivez-la pour les connexions locales ou configurez votre serveur.' : `LM Studio (${response.status}) : ${detail}`), { permanent: response.status < 500 });
    }
    return readInference(response, onProgress);
  }
  return { list, infer, fromRef, get: ref => catalog.get(ref) };
}
module.exports = { createLMStudio, fromRef };
