// Native Ollama integration: models are detected from the local daemon and
// run through /api/chat so the context size (num_ctx) can be set — the
// OpenAI-compatible endpoint silently truncates to Ollama's small default.
const prefix = 'ollama::';
const toRef = name => prefix + encodeURIComponent(name);
const fromRef = ref => typeof ref === 'string' && ref.startsWith(prefix) ? decodeURIComponent(ref.slice(prefix.length)) : null;

function baseUrl() {
  const raw = String(process.env.OLLAMA_HOST || '127.0.0.1:11434').trim();
  const withScheme = /^https?:\/\//i.test(raw) ? raw : 'http://' + raw;
  const u = new URL(withScheme);
  if (u.hostname === '0.0.0.0') u.hostname = '127.0.0.1';
  return u.origin;
}

// Convert OpenAI-style chat messages to Ollama's /api/chat format.
function toOllamaMessages(messages) {
  return (messages || []).map(m => {
    const out = { role: m.role };
    if (Array.isArray(m.content)) {
      out.content = m.content.filter(p => p.type === 'text').map(p => p.text).join('\n');
      const images = m.content.filter(p => p.type === 'image_url')
        .map(p => String(p.image_url?.url || '').match(/^data:image\/[\w.+-]+;base64,(.+)$/)?.[1]).filter(Boolean);
      if (images.length) out.images = images;
    } else out.content = m.content == null ? '' : String(m.content);
    if (m.tool_calls?.length) out.tool_calls = m.tool_calls.map(c => {
      let args = c.function?.arguments ?? {};
      if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = {}; } }
      return { function: { name: c.function?.name, arguments: args } };
    });
    return out;
  });
}

async function readOllamaStream(response, onProgress = () => {}) {
  const decoder = new TextDecoder();
  let buffer = '', content = '', thinking = '', thinkStart = 0, thinkEnd = 0, last = 0, final = null;
  const toolCalls = [];
  const push = (force = false) => {
    if (!force && Date.now() - last < 60) return;
    last = Date.now();
    const isThinking = Boolean(thinkStart && !thinkEnd && !content && !toolCalls.length);
    onProgress({ content, thinking: thinking.trim(), thinkingMs: thinkStart ? (thinkEnd || Date.now()) - thinkStart : 0, isThinking, toolCount: toolCalls.length });
  };
  const handle = line => {
    if (!line.trim()) return;
    const chunk = JSON.parse(line);
    if (chunk.error) throw Error('Ollama : ' + chunk.error);
    const msg = chunk.message || {};
    if (msg.thinking) { if (!thinkStart) thinkStart = Date.now(); thinking += msg.thinking; }
    if (msg.content) { if (thinkStart && !thinkEnd) thinkEnd = Date.now(); content += msg.content; }
    for (const c of msg.tool_calls || []) toolCalls.push(c);
    if (chunk.done) final = chunk;
    push();
  };
  for await (const part of response.body) {
    buffer += decoder.decode(part, { stream: true });
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) { handle(buffer.slice(0, i)); buffer = buffer.slice(i + 1); }
  }
  buffer += decoder.decode();
  if (buffer.trim()) handle(buffer);
  if (!final) throw Error('Réponse Ollama interrompue.');
  push(true);
  const message = {
    role: 'assistant',
    content,
    ...(thinking.trim() ? { thinking: thinking.trim(), thinkingMs: thinkStart ? (thinkEnd || Date.now()) - thinkStart : 0 } : {}),
    ...(toolCalls.length ? { tool_calls: toolCalls.map((c, n) => ({ id: `call_${Date.now().toString(36)}_${n}`, type: 'function', function: { name: c.function?.name, arguments: JSON.stringify(c.function?.arguments ?? {}) } })) } : {}),
  };
  const evalSeconds = Number(final.eval_duration) / 1e9;
  return {
    choices: [{ message, finish_reason: toolCalls.length ? 'tool_calls' : 'stop' }],
    usage: { prompt_tokens: final.prompt_eval_count ?? null, completion_tokens: final.eval_count ?? null },
    ...(evalSeconds > 0 && final.eval_count ? { timings: { predicted_per_second: final.eval_count / evalSeconds } } : {}),
  };
}

function createOllama({ notify = () => {}, contextSetting = () => 0, fetchImpl = (...a) => fetch(...a) } = {}) {
  let catalog = new Map();
  async function list() {
    try {
      const r = await fetchImpl(baseUrl() + '/api/tags', { signal: AbortSignal.timeout(1500) });
      if (!r.ok) return [];
      const tags = (await r.json()).models || [];
      const models = await Promise.all(tags.map(async t => {
        let info = {};
        try {
          const s = await fetchImpl(baseUrl() + '/api/show', { method: 'POST', body: JSON.stringify({ model: t.name }), signal: AbortSignal.timeout(3000) });
          if (s.ok) info = await s.json();
        } catch {}
        const caps = Array.isArray(info.capabilities) ? info.capabilities : [];
        if (caps.includes('embedding') && !caps.includes('completion')) return null;
        const ctxKey = Object.keys(info.model_info || {}).find(k => k.endsWith('.context_length'));
        return {
          name: t.name, path: toRef(t.name), size: Number(t.size) || 0, owned: false,
          localService: 'Ollama', format: String(t.details?.format || 'gguf').toUpperCase(),
          vision: caps.includes('vision'), tools: caps.length ? caps.includes('tools') : true,
          contextLimit: Number(info.model_info?.[ctxKey]) || 0,
        };
      }));
      catalog = new Map(models.filter(Boolean).map(m => [m.path, m]));
      return [...catalog.values()];
    } catch { return []; }
  }
  const get = ref => catalog.get(ref) || null;
  // Context actually requested from Ollama: the user setting when set,
  // otherwise the model's trained window capped to keep memory reasonable.
  function activeContext(ref) {
    const trained = get(ref)?.contextLimit || 32768;
    const setting = Number(contextSetting()) || 0;
    return Math.min(trained, setting > 0 ? setting : 32768);
  }
  async function infer({ ref, messages, tools, effort, signal, onProgress }) {
    const name = fromRef(ref);
    if (!name) throw Error('Modèle Ollama invalide.');
    if (!catalog.has(ref)) await list();
    const model = get(ref);
    if (!model) throw Object.assign(Error('Modèle Ollama introuvable. Vérifiez qu’Ollama est lancé (ollama serve).'), { permanent: true });
    notify('Ollama · ' + name);
    const body = {
      model: name,
      messages: toOllamaMessages(messages),
      ...(tools?.length && model.tools ? { tools } : {}),
      stream: true,
      options: { num_ctx: activeContext(ref) },
      ...(effort === 'instant' ? { think: false } : {}),
    };
    let response;
    try {
      response = await fetchImpl(baseUrl() + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.any([signal || new AbortController().signal, AbortSignal.timeout(600000)]) });
    } catch (e) {
      if (signal?.aborted) throw e;
      throw Object.assign(Error('Ollama ne répond pas : ' + e.message), { retryable: true });
    }
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      if (/does not support thinking/i.test(detail) && body.think === false) {
        delete body.think;
        return infer({ ref, messages, tools, effort: 'medium', signal, onProgress });
      }
      if (/context|too long|exceed/i.test(detail)) throw Object.assign(Error(`Contexte saturé (Ollama) : ${detail}`), { needsCompaction: true });
      throw Object.assign(Error(`Ollama (${response.status}) : ${detail}`), { permanent: response.status < 500 });
    }
    return readOllamaStream(response, onProgress);
  }
  return { list, get, infer, fromRef, activeContext };
}

module.exports = { createOllama, toOllamaMessages, readOllamaStream, fromRef, toRef };
