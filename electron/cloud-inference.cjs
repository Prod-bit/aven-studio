const { readInference } = require('./inference-stream.cjs');

const PROVIDERS = {
  openai: {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    protocol: 'openai',
    defaultContext: 200000,
    fallbackModels: ['gpt-4.1', 'gpt-4.1-mini', 'o3', 'o4-mini', 'gpt-4o'],
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    baseUrl: 'https://api.anthropic.com/v1',
    protocol: 'anthropic',
    defaultContext: 200000,
    fallbackModels: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'],
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    protocol: 'openai',
    defaultContext: 1048576,
    fallbackModels: ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.0-flash'],
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    protocol: 'openai',
    defaultContext: 200000,
    fallbackModels: ['anthropic/claude-sonnet-4', 'openai/gpt-4.1', 'google/gemini-2.5-pro', 'deepseek/deepseek-r1'],
  },
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    protocol: 'openai',
    defaultContext: 128000,
    fallbackModels: ['deepseek-reasoner', 'deepseek-chat'],
  },
  xai: {
    id: 'xai',
    label: 'xAI (Grok)',
    baseUrl: 'https://api.x.ai/v1',
    protocol: 'openai',
    defaultContext: 131072,
    fallbackModels: ['grok-3', 'grok-3-mini'],
  },
  groq: {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    protocol: 'openai',
    defaultContext: 131072,
    fallbackModels: ['llama-3.3-70b-versatile', 'qwen-qwq-32b'],
  },
  mistral: {
    id: 'mistral',
    label: 'Mistral',
    baseUrl: 'https://api.mistral.ai/v1',
    protocol: 'openai',
    defaultContext: 128000,
    fallbackModels: ['mistral-large-latest', 'codestral-latest'],
  },
  nvidia: {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    protocol: 'openai',
    defaultContext: 131072,
    fallbackModels: [
      'qwen/qwen3-235b-a22b',
      'qwen/qwen2.5-coder-32b-instruct',
      'deepseek-ai/deepseek-r1',
      'deepseek-ai/deepseek-v3.1',
      'meta/llama-3.3-70b-instruct',
      'nvidia/llama-3.3-nemotron-super-49b-v1',
      'mistralai/mistral-large-2-instruct',
    ],
  },
  custom: {
    id: 'custom',
    label: 'Compatible OpenAI',
    baseUrl: '',
    protocol: 'openai',
    defaultContext: 128000,
    fallbackModels: [],
  },
};

function detectProvider(apiKey = '', name = '', customBaseUrl = '', forcedProvider = '') {
  if (forcedProvider && forcedProvider !== 'auto' && PROVIDERS[forcedProvider]) return forcedProvider;
  const k = String(apiKey || '').trim();
  const hint = `${name || ''} ${customBaseUrl || ''}`.toLowerCase();
  if (k.startsWith('sk-ant-')) return 'anthropic';
  if (k.startsWith('AIza')) return 'gemini';
  if (k.startsWith('sk-or-')) return 'openrouter';
  if (k.startsWith('nvapi-')) return 'nvidia';
  if (k.startsWith('xai-')) return 'xai';
  if (k.startsWith('gsk_')) return 'groq';
  if (/anthropic|claude/.test(hint)) return 'anthropic';
  if (/gemini|generativelanguage|google/.test(hint)) return 'gemini';
  if (/openrouter/.test(hint)) return 'openrouter';
  if (/nvidia|integrate\.api\.nvidia|\bnim\b/.test(hint)) return 'nvidia';
  if (/deepseek/.test(hint)) return 'deepseek';
  if (/mistral|codestral/.test(hint)) return 'mistral';
  if (/groq/.test(hint)) return 'groq';
  if (/x\.ai|grok|\bxai\b/.test(hint)) return 'xai';
  if (customBaseUrl && !/openai\.com/i.test(customBaseUrl)) return 'custom';
  if (k.startsWith('sk-')) return 'openai';
  return customBaseUrl ? 'custom' : 'openai';
}

function estimateModelContext(providerId, modelId) {
  const m = String(modelId || '').toLowerCase();
  if (/gemini-2|gemini-1\.5|gemini-3/.test(m)) return 1048576;
  if (/gpt-4\.1/.test(m)) return 1047576;
  if (/claude-(opus|sonnet|haiku)-5|claude-(fable|mythos)|claude-opus-4-[678]|claude-sonnet-4-6/.test(m)) return 1000000;
  if (/kimi-k3|kimi-k2\.5|kimi-k2|mistral-large-4/.test(m)) return 262144;
  if (/claude|o3|o4|gpt-5|gpt-4o|minimax-m3|glm-5/.test(m)) return 200000;
  if (/starcoder2/.test(m)) return 16384;
  if (/qwen2\.5-coder/.test(m)) return 32768;
  if (/gemma-3-4b|gemma-3-12b|gemma-3-27b/.test(m)) return 131072;
  if (/grok|deepseek|mistral|llama-3|llama-4|qwen|nemotron|step-5/.test(m)) return 131072;
  return PROVIDERS[providerId]?.defaultContext || 128000;
}

function maskKey(raw) {
  const s = String(raw || '').trim();
  if (s.length <= 10) return '••••••••';
  return `${s.slice(0, 7)}••••${s.slice(-4)}`;
}

async function discoverModels({ provider, apiKey, baseUrl }) {
  const cfg = PROVIDERS[provider] || PROVIDERS.custom;
  const root = String(baseUrl || cfg.baseUrl || '').replace(/\/+$/, '');
  if (!root) return cfg.fallbackModels.map(id => ({ id, contextLimit: estimateModelContext(provider, id) }));

  try {
    const headers =
      cfg.protocol === 'anthropic'
        ? { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }
        : (apiKey ? { Authorization: `Bearer ${apiKey}` } : {});
    const r = await fetch(`${root}/models`, { headers, signal: AbortSignal.timeout(12000) });
    if (!r.ok) {
      if (r.status === 401 || r.status === 403) throw Error(`Clé API refusée (${r.status}). Vérifiez votre clé.`);
      return cfg.fallbackModels.map(id => ({ id, contextLimit: estimateModelContext(provider, id) }));
    }
    const json = await r.json();
    const rawList = Array.isArray(json.data) ? json.data : Array.isArray(json.models) ? json.models : [];
    const skipRe = /(embedding|embed|rerank|retriever|guard|reward|whisper|tts-|dall-e|moderation|babbage|davinci|realtime|audio|transcribe|imagen|veo|aqa|sdxl|flux|stable-diffusion|cosmos|trellis|parakeet|riva|canary|deplot|kosmos|ocr|parse|clip|detector|gliner|-pii\b|content-safety|calibration)/i;
    const cleaned = rawList
      .map(item => ({
        id: String(item.id || item.name || '').replace(/^models\//, ''),
        contextLimit: Number(item.context_length || item.input_token_limit) || estimateModelContext(provider, item.id || item.name),
      }))
      .filter(m => m.id && !skipRe.test(m.id));
    if (!cleaned.length) {
      return cfg.fallbackModels.map(id => ({ id, contextLimit: estimateModelContext(provider, id) }));
    }
    if (provider === 'nvidia') {
      const rank = (id) => {
        const s = id.toLowerCase();
        if (/qwen3|qwen2\.5-coder/.test(s)) return 0;
        if (/deepseek-r1|deepseek-v3/.test(s)) return 1;
        if (/kimi|glm-4|gpt-oss/.test(s)) return 2;
        if (/nemotron.*super|nemotron.*ultra|llama-4|llama-3\.3/.test(s)) return 3;
        if (/qwen|deepseek|mistral|codestral|gemma-3/.test(s)) return 4;
        return 5;
      };
      cleaned.sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));
    }
    // Deduplicate and cap at 60 top models
    const seen = new Set();
    const out = [];
    for (const m of cleaned) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      out.push(m);
      if (out.length >= 60) break;
    }
    return out;
  } catch (e) {
    if (/Clé API refusée/.test(e.message)) throw e;
    return cfg.fallbackModels.map(id => ({ id, contextLimit: estimateModelContext(provider, id) }));
  }
}

function toAnthropicPayload(modelId, messages, tools, effort = 'medium') {
  const systemParts = [];
  const outMsgs = [];
  for (const m of messages || []) {
    if (m.role === 'system') {
      systemParts.push(typeof m.content === 'string' ? m.content : JSON.stringify(m.content));
      continue;
    }
    if (m.role === 'tool') {
      const block = {
        type: 'tool_result',
        tool_use_id: m.tool_call_id || 'tool_0',
        content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content || ''),
      };
      const prev = outMsgs[outMsgs.length - 1];
      if (prev && prev.role === 'user' && Array.isArray(prev.content) && prev.content[0]?.type === 'tool_result') {
        prev.content.push(block);
      } else {
        outMsgs.push({ role: 'user', content: [block] });
      }
      continue;
    }
    if (m.role === 'assistant') {
      const blocks = Array.isArray(m._anthropicThinking) ? m._anthropicThinking.map(b => ({ ...b })) : [];
      if (typeof m.content === 'string' && m.content) blocks.push({ type: 'text', text: m.content });
      for (const tc of m.tool_calls || []) {
        let input = {};
        try {
          input = typeof tc.function?.arguments === 'string' ? JSON.parse(tc.function.arguments || '{}') : tc.function?.arguments || {};
        } catch {}
        blocks.push({ type: 'tool_use', id: tc.id, name: tc.function?.name, input });
      }
      if (blocks.length) outMsgs.push({ role: 'assistant', content: blocks });
      continue;
    }
    // User message (may contain data URL images)
    if (Array.isArray(m.content)) {
      const blocks = [];
      for (const part of m.content) {
        if (part.type === 'text') blocks.push({ type: 'text', text: part.text });
        else if (part.type === 'image_url' && part.image_url?.url) {
          const match = String(part.image_url.url).match(/^data:(image\/[a-z+]+);base64,(.+)$/i);
          if (match) blocks.push({ type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } });
        }
      }
      outMsgs.push({ role: 'user', content: blocks.length ? blocks : [{ type: 'text', text: ' ' }] });
    } else {
      outMsgs.push({ role: 'user', content: String(m.content || ' ') });
    }
  }
  const anthropicTools = (tools || []).map(t => ({
    name: t.function.name,
    description: t.function.description || '',
    input_schema: t.function.parameters || { type: 'object', properties: {} },
  }));
  const id = String(modelId || '').toLowerCase();
  // Claude 4.6 and later use adaptive thinking steered by output_config.effort;
  // budget_tokens is rejected there. Thinking cannot be disabled on several of
  // them, so "instant" maps to the lowest effort instead.
  const adaptive = /claude-(opus|sonnet|haiku)-5|claude-(fable|mythos)|claude-opus-4-[678]|claude-sonnet-4-6/.test(id);
  const legacyThinking = !adaptive && /claude-(3-7|sonnet-4|opus-4|haiku-4-5)/.test(id);
  const budget = effort === 'high' ? 16384 : effort === 'medium' ? 6144 : effort === 'low' ? 2048 : 0;
  const thinkingConfig = adaptive
    ? { thinking: { type: 'adaptive', display: 'summarized' }, output_config: { effort: effort === 'instant' ? 'low' : effort } }
    : legacyThinking && budget > 0
      ? { thinking: { type: 'enabled', budget_tokens: budget } }
      : {};
  const maxTokens = adaptive ? 64000 : /claude-3-5|claude-3-haiku|claude-3-opus/.test(id) ? 8192 : 32000;
  // Prompt caching: the tool list and system prompt are stable across agent
  // turns, and the last message marks the growing conversation prefix.
  if (anthropicTools.length) anthropicTools[anthropicTools.length - 1].cache_control = { type: 'ephemeral' };
  const lastMsg = outMsgs[outMsgs.length - 1];
  if (lastMsg) {
    if (typeof lastMsg.content === 'string') lastMsg.content = [{ type: 'text', text: lastMsg.content }];
    const lastBlock = lastMsg.content[lastMsg.content.length - 1];
    if (lastBlock && lastBlock.type !== 'thinking') lastBlock.cache_control = { type: 'ephemeral' };
  }
  // Server-side refusal fallback for the models that support it.
  const fallback = /claude-(fable-5-[12]|opus-5|sonnet-5-5)/.test(id);
  return {
    model: modelId,
    max_tokens: maxTokens,
    stream: true,
    ...thinkingConfig,
    ...(fallback ? { fallbacks: 'default', _beta: 'server-side-fallback-2026-07-01' } : {}),
    ...(systemParts.length ? { system: [{ type: 'text', text: systemParts.join('\n\n'), cache_control: { type: 'ephemeral' } }] } : {}),
    messages: outMsgs,
    ...(anthropicTools.length ? { tools: anthropicTools } : {}),
  };
}

async function readAnthropicStream(response, onProgress = () => {}) {
  const message = { role: 'assistant', content: '' };
  let thinking = '', thinkStart = 0, thinkEnd = 0, promptTokens = null, completionTokens = null;
  const blocks = new Map();
  let buffer = '', lastUpdate = 0, stopReason = null, streamError = null;

  const pushSnap = (force = false) => {
    if (!force && Date.now() - lastUpdate < 60) return;
    lastUpdate = Date.now();
    const toolCount = [...blocks.values()].filter(b => b.type === 'tool_use').length;
    const isThinking = Boolean(thinkStart && !thinkEnd && !message.content && toolCount === 0);
    const thinkingMs = thinkStart ? ((isThinking ? Date.now() : thinkEnd || Date.now()) - thinkStart) : 0;
    onProgress({ content: message.content, thinking: thinking.trim(), thinkingMs, isThinking, toolCount });
  };

  const handleBlock = raw => {
    const dataLine = raw.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n');
    if (!dataLine) return;
    let ev;
    try { ev = JSON.parse(dataLine); } catch { return; }
    if (ev.type === 'message_start' && ev.message?.usage) {
      const u = ev.message.usage;
      promptTokens = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
    } else if (ev.type === 'error') {
      streamError = ev.error?.message || 'erreur de flux';
    } else if (ev.type === 'message_delta' && ev.delta?.stop_reason) {
      stopReason = ev.delta.stop_reason;
      if (ev.usage) completionTokens = ev.usage.output_tokens ?? completionTokens;
    } else if (ev.type === 'message_delta' && ev.usage) {
      completionTokens = ev.usage.output_tokens ?? completionTokens;
    } else if (ev.type === 'content_block_start') {
      const b = ev.content_block || {};
      if (b.type === 'tool_use') blocks.set(ev.index, { type: 'tool_use', id: b.id, name: b.name, argsJson: '' });
      else if (b.type === 'thinking') { if (!thinkStart) thinkStart = Date.now(); blocks.set(ev.index, { type: 'thinking', text: '', signature: b.signature || '' }); }
      else if (b.type === 'redacted_thinking') blocks.set(ev.index, { type: 'redacted_thinking', data: b.data });
      else blocks.set(ev.index, { type: 'text' });
    } else if (ev.type === 'content_block_delta') {
      const d = ev.delta || {};
      if (d.type === 'text_delta' && typeof d.text === 'string') {
        if (thinkStart && !thinkEnd) thinkEnd = Date.now();
        message.content += d.text;
      } else if (d.type === 'thinking_delta' && typeof d.thinking === 'string') {
        if (!thinkStart) thinkStart = Date.now();
        thinkEnd = Date.now();
        thinking += d.thinking;
        const blk = blocks.get(ev.index);
        if (blk?.type === 'thinking') blk.text += d.thinking;
      } else if (d.type === 'signature_delta' && typeof d.signature === 'string') {
        const blk = blocks.get(ev.index);
        if (blk?.type === 'thinking') blk.signature += d.signature;
      } else if (d.type === 'input_json_delta' && typeof d.partial_json === 'string') {
        const blk = blocks.get(ev.index);
        if (blk && blk.type === 'tool_use') blk.argsJson += d.partial_json;
      }
    }
    pushSnap(false);
  };

  const reader = response.body.getReader(), decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n');
      let i;
      while ((i = buffer.indexOf('\n\n')) >= 0) {
        handleBlock(buffer.slice(0, i));
        buffer = buffer.slice(i + 2);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) handleBlock(buffer);
  } finally {
    reader.releaseLock();
  }

  const toolCalls = [...blocks.entries()]
    .sort((a, b) => a[0] - b[0])
    .filter(([, b]) => b.type === 'tool_use')
    .map(([, b]) => ({ id: b.id, type: 'function', function: { name: b.name, arguments: b.argsJson || '{}' } }));
  if (streamError) throw Object.assign(Error('API Anthropic : ' + streamError), /overloaded|rate/i.test(streamError) ? {} : { permanent: false });
  if (stopReason === 'refusal' && !message.content && !toolCalls.length)
    throw Object.assign(Error('Le modèle a refusé cette demande (refus de sécurité). Reformulez ou choisissez un autre modèle.'), { permanent: true });
  if (stopReason === 'max_tokens' && toolCalls.length) {
    // A tool call cut off by max_tokens has incomplete arguments: drop it.
    toolCalls.splice(0);
    message.content += '\n[Réponse tronquée : limite de longueur atteinte.]';
  }
  if (toolCalls.length) message.tool_calls = toolCalls;
  // Signed thinking blocks must be sent back unchanged on the next request
  // (required while a tool loop is in progress when thinking is on).
  const signed = [...blocks.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b)
    .filter(b => (b.type === 'thinking' && b.signature) || b.type === 'redacted_thinking')
    .map(b => b.type === 'thinking' ? { type: 'thinking', thinking: b.text, signature: b.signature } : { type: 'redacted_thinking', data: b.data });
  if (signed.length) message._anthropicThinking = signed;
  if (thinking.trim()) {
    message.thinking = thinking.trim();
    message.thinkingMs = thinkStart ? (thinkEnd || Date.now()) - thinkStart : 0;
  }
  pushSnap(true);
  return {
    choices: [{ message }],
    usage: { prompt_tokens: promptTokens, completion_tokens: completionTokens },
    timings: null,
  };
}

async function inferCloud({ provider, apiKey, baseUrl, modelId, messages, tools, effort = 'medium', onProgress, onQuota, signal }) {
  const cfg = PROVIDERS[provider] || PROVIDERS.custom;
  const root = String(baseUrl || cfg.baseUrl || '').replace(/\/+$/, '');
  if (!root) throw Error('Adresse API manquante pour ce fournisseur.');
  const started = Date.now();
  let omitEffortParam = false;

  for (let attempt = 0; attempt < 4; attempt++) {
    if (signal?.aborted) throw Error('Arrêt demandé');
    const url = cfg.protocol === 'anthropic' ? `${root}/messages` : `${root}/chat/completions`;
    const headers =
      cfg.protocol === 'anthropic'
        ? { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }
        : {
            'Content-Type': 'application/json',
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
            ...(provider === 'openrouter' ? { 'HTTP-Referer': 'https://aven.studio', 'X-Title': 'Aven Studio' } : {}),
          };
    const isReasoningModel = /^(o1|o3|o4|gpt-5)|gemini-2\.5|deepseek-r1|deepseek-v3|qwq|qwen3|nemotron.*(ultra|super|reasoning)|kimi-k3|grok-3-mini/i.test(modelId || '');
    const effortParam = !omitEffortParam && isReasoningModel
      ? { reasoning_effort: effort === 'instant' ? (provider === 'openai' ? 'low' : 'none') : effort }
      : {};
    const payload =
      cfg.protocol === 'anthropic'
        ? (() => {
            const p = toAnthropicPayload(modelId, messages, tools, effort);
            if (omitEffortParam) { delete p.thinking; delete p.output_config; }
            return p;
          })()
        : {
            model: modelId,
            messages: (messages || []).map(({ _anthropicThinking, ...m }) => m),
            ...(tools?.length ? { tools } : {}),
            ...effortParam,
            stream: true,
            ...(provider === 'openai' || provider === 'openrouter' ? { stream_options: { include_usage: true } } : {}),
          };

    const { _beta, ...body } = payload;
    if (_beta) headers['anthropic-beta'] = _beta;
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, AbortSignal.timeout(240000)]),
    });

    if (response.ok) {
      const result =
        cfg.protocol === 'anthropic'
          ? await readAnthropicStream(response, onProgress)
          : await readInference(response, onProgress);
      const elapsedSec = Math.max(0.1, (Date.now() - started) / 1000);
      if (!result.timings && result.usage?.completion_tokens) {
        result.timings = { predicted_per_second: result.usage.completion_tokens / elapsedSec };
      }
      try {
        onQuota?.({
          provider,
          modelId,
          headers: response.headers,
          status: response.status,
          promptTokens: result.usage?.prompt_tokens || 0,
          completionTokens: result.usage?.completion_tokens || 0,
        });
      } catch {}
      return result;
    }

    if (response.status === 429) {
      try {
        onQuota?.({ provider, modelId, headers: response.headers, status: 429 });
      } catch {}
    }

    const detail = await response.text();
    if (response.status === 400 && !omitEffortParam && /reasoning_effort|thinking|budget_tokens|output_config|effort/i.test(detail)) {
      omitEffortParam = true;
      continue;
    }
    if (response.status === 401 || response.status === 403) {
      throw Object.assign(Error(`Clé API ${cfg.label} invalide ou refusée (${response.status}).`), { permanent: true });
    }
    if (/context[_ ]?(length|window|limit)|maximum context|too many tokens|prompt is too long|input is too long|reduce the length|exceeds? (the )?(context|token limit)/i.test(detail) || response.status === 413) {
      throw Object.assign(Error(`Contexte saturé (${response.status}) : ${detail.slice(0, 220)}`), { needsCompaction: true });
    }
    if ((response.status === 429 || response.status >= 500) && attempt < 3) {
      // Honour the provider's Retry-After (seconds or HTTP date), capped at 2 min.
      const header = response.headers.get('retry-after');
      let wait = 1500 * 2 ** attempt;
      if (header) {
        const secs = Number(header);
        const ms = Number.isFinite(secs) ? secs * 1000 : Date.parse(header) - Date.now();
        if (Number.isFinite(ms) && ms > 0) wait = Math.min(120000, ms);
      }
      await new Promise((r, j) => {
        const t = setTimeout(r, wait);
        signal?.addEventListener('abort', () => { clearTimeout(t); j(Error('Arrêt demandé')); }, { once: true });
      });
      continue;
    }
    throw Object.assign(Error(`API ${cfg.label} (${response.status}) : ${detail.slice(0, 240)}`), { permanent: response.status < 500 });
  }
  throw Error(`API ${cfg.label} temporairement indisponible.`);
}

module.exports = { PROVIDERS, detectProvider, estimateModelContext, maskKey, discoverModels, inferCloud };
