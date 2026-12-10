// Provider adapters without network: Anthropic payload (adaptive thinking,
// caching, signed thinking replay, Retry-After) and Ollama conversion.
const assert = require('node:assert/strict');
const { inferCloud } = require('../electron/cloud-inference.cjs');
const { createOllama, toOllamaMessages } = require('../electron/ollama.cjs');

const sse = events => new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { status: 200 });

(async () => {
  const sent = [];
  let calls = 0;
  global.fetch = async (url, opts) => {
    calls++;
    if (calls === 1) return new Response('busy', { status: 429, headers: { 'retry-after': '0.05' } });
    sent.push({ url, headers: opts.headers, body: JSON.parse(opts.body) });
    return sse([
      { type: 'message_start', message: { usage: { input_tokens: 10, cache_read_input_tokens: 90, cache_creation_input_tokens: 5 } } },
      { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'Je lis le fichier.' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig123' } },
      { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'tu1', name: 'project_read' } },
      { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"path":"a.js"}' } },
      { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 7 } },
    ]);
  };
  const started = Date.now();
  const result = await inferCloud({
    provider: 'anthropic', apiKey: 'sk-ant-test', modelId: 'claude-opus-5-5', effort: 'instant',
    messages: [{ role: 'system', content: 'Sys' }, { role: 'user', content: 'Lis a.js' }],
    tools: [{ type: 'function', function: { name: 'project_read', parameters: { type: 'object', properties: {} } } }],
    signal: new AbortController().signal,
  });
  assert.ok(Date.now() - started < 2000, 'Retry-After is honoured instead of the long default backoff');
  const body = sent[0].body;
  assert.deepEqual(body.thinking, { type: 'adaptive', display: 'summarized' });
  assert.deepEqual(body.output_config, { effort: 'low' });
  assert.equal(body.max_tokens, 64000);
  assert.equal(body.fallbacks, 'default');
  assert.equal(sent[0].headers['anthropic-beta'], 'server-side-fallback-2026-07-01');
  assert.ok(!('_beta' in body));
  assert.deepEqual(body.system[0].cache_control, { type: 'ephemeral' });
  assert.deepEqual(body.tools.at(-1).cache_control, { type: 'ephemeral' });
  assert.deepEqual(body.messages.at(-1).content.at(-1).cache_control, { type: 'ephemeral' });
  const msg = result.choices[0].message;
  assert.equal(result.usage.prompt_tokens, 105);
  assert.equal(msg.tool_calls[0].function.arguments, '{"path":"a.js"}');
  assert.deepEqual(msg._anthropicThinking, [{ type: 'thinking', thinking: 'Je lis le fichier.', signature: 'sig123' }]);

  // The signed block is replayed first in the assistant turn.
  await inferCloud({
    provider: 'anthropic', apiKey: 'sk-ant-test', modelId: 'claude-opus-5-5', effort: 'high',
    messages: [{ role: 'user', content: 'Lis a.js' }, msg, { role: 'tool', tool_call_id: 'tu1', content: 'contenu' }],
    signal: new AbortController().signal,
  });
  const replay = sent[1].body.messages[1].content;
  assert.equal(replay[0].type, 'thinking');
  assert.equal(replay[0].signature, 'sig123');
  assert.equal(replay[1].type, 'tool_use');

  // Older models keep budget_tokens; OpenAI-style providers never see the private field.
  global.fetch = async (url, opts) => { sent.push({ url, headers: opts.headers, body: JSON.parse(opts.body) }); return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'ok' } }] })); };
  await inferCloud({ provider: 'anthropic', apiKey: 'k', modelId: 'claude-sonnet-4-20250514', effort: 'low', messages: [{ role: 'user', content: 'x' }], signal: new AbortController().signal }).catch(() => {});
  assert.deepEqual(sent.at(-1).body.thinking, { type: 'enabled', budget_tokens: 2048 });
  await inferCloud({ provider: 'custom', apiKey: '', baseUrl: 'http://127.0.0.1:1/v1', modelId: 'm', messages: [{ role: 'assistant', content: 'a', _anthropicThinking: [{}] }], signal: new AbortController().signal });
  assert.ok(!('_anthropicThinking' in sent.at(-1).body.messages[0]));
  assert.ok(!('Authorization' in sent.at(-1).headers));

  // Ollama: message conversion and NDJSON stream with a tool call.
  const converted = toOllamaMessages([
    { role: 'user', content: [{ type: 'text', text: 'Vois' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,QUJD' } }] },
    { role: 'assistant', content: '', tool_calls: [{ id: 'c', function: { name: 'f', arguments: '{"a":1}' } }] },
  ]);
  assert.deepEqual(converted[0], { role: 'user', content: 'Vois', images: ['QUJD'] });
  assert.deepEqual(converted[1].tool_calls[0].function.arguments, { a: 1 });
  const ollamaBodies = [];
  const ollama = createOllama({
    contextSetting: () => 0,
    fetchImpl: async (url, opts) => {
      if (url.endsWith('/api/tags')) return new Response(JSON.stringify({ models: [{ name: 'qwen:7b', size: 5, details: { format: 'gguf' } }] }));
      if (url.endsWith('/api/show')) return new Response(JSON.stringify({ capabilities: ['completion', 'tools'], model_info: { 'qwen2.context_length': 131072 } }));
      ollamaBodies.push(JSON.parse(opts.body));
      return new Response([
        { message: { content: 'Bon' } },
        { message: { content: 'jour', tool_calls: [{ function: { name: 'f', arguments: { a: 1 } } }] } },
        { done: true, prompt_eval_count: 12, eval_count: 4, eval_duration: 1e9 },
      ].map(x => JSON.stringify(x)).join('\n') + '\n');
    },
  });
  const models = await ollama.list();
  assert.equal(models[0].path, 'ollama::qwen%3A7b');
  assert.equal(ollama.activeContext(models[0].path), 32768, 'context capped by default');
  const out = await ollama.infer({ ref: models[0].path, messages: [{ role: 'user', content: 'Salut' }], tools: [{ type: 'function', function: { name: 'f' } }], signal: new AbortController().signal });
  assert.equal(ollamaBodies[0].options.num_ctx, 32768);
  assert.equal(out.choices[0].message.content, 'Bonjour');
  assert.equal(JSON.parse(out.choices[0].message.tool_calls[0].function.arguments).a, 1);
  assert.equal(out.usage.prompt_tokens, 12);
  console.log('Fournisseurs : thinking adaptatif, cache, relecture signée, Retry-After et Ollama vérifiés.');
})().catch(e => { console.error(e); process.exit(1); });
