// Regression checks for the P0 fixes: literal project_edit replacements,
// unique old_text, long waits that free the agent, and keyless local
// OpenAI-compatible servers usable in offline mode.
const { _electron } = require('playwright-core');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');

const call = (id, name, args) => ({ role: 'assistant', content: '', tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }] });

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aven-p0-')), data = path.join(tmp, 'data'), project = path.join(tmp, 'project');
  fs.mkdirSync(path.join(data, 'models'), { recursive: true });
  fs.mkdirSync(project);
  const model = path.join(data, 'models', 'test.gguf'), bin = path.join(tmp, 'server'), file = path.join(project, 'a.js');
  fs.writeFileSync(model, 'fake');
  fs.writeFileSync(bin, '#!/bin/sh\nsleep 30\n', { mode: 0o755 });
  fs.writeFileSync(file, 'price = X;\ndup();\ndup();\n');
  fs.writeFileSync(path.join(data, 'aven-data.json'), JSON.stringify({
    projects: [{ id: 'p', name: 'project', path: project }],
    model,
    conversations: [
      { id: 'edit', projectId: 'p', title: 'Edit', messages: [] },
      { id: 'wait', projectId: '', title: 'Wait', messages: [] },
      { id: 'local', projectId: '', title: 'Local', messages: [] },
      { id: 'nap', projectId: '', title: 'Nap', messages: [] },
    ],
    apiKeys: [{ id: 'k', name: 'Ollama', provider: 'custom', baseUrl: 'http://127.0.0.1:11434/v1', keyless: true, secret: '', maskedKey: 'Sans clé', models: [{ id: 'llama' }] }],
    settings: { context: 0, offline: true, autoResume: true, confirmFileChanges: false },
  }));
  let app;
  try {
    app = await _electron.launch({ args: ['.'], env: { ...process.env, AVEN_USER_DATA: data, AVEN_LLAMA_SERVER: bin } });
    await app.evaluate((_electron, script) => {
      global.script = script;
      global.cloudRequests = [];
      global.fetch = async (uri, opts = {}) => {
        const url = String(uri);
        if (url.includes(':11434/api/')) return new Response('{}', { status: 404 });
        if (url.endsWith('/health')) return new Response('{}');
        if (url.endsWith('/props')) return new Response('{}', { status: 404 });
        if (url.startsWith('http://127.0.0.1:11434/')) global.cloudRequests.push({ url, headers: opts.headers || {} });
        const message = global.script.shift() || { role: 'assistant', content: 'Terminé.' };
        return new Response(JSON.stringify({ choices: [{ message }] }), { status: 200 });
      };
    }, [
      call('e1', 'project_edit', { path: 'a.js', old_text: 'X', new_text: '"$&" + $1' }),
      call('e2', 'project_edit', { path: 'a.js', old_text: 'dup();', new_text: 'once();' }),
      { role: 'assistant', content: 'Édition terminée.' },
      call('w1', 'task_wait', { seconds: 3600, reason: 'test' }),
      { role: 'assistant', content: 'Réponse du serveur local.' },
      call('n1', 'task_wait', { seconds: 31 }),
      { role: 'assistant', content: 'Réveillé.' },
    ]);
    const page = await app.firstWindow();

    await page.evaluate(({ model }) => window.aven.run({ conversationId: 'edit', model, text: 'Modifie a.js' }), { model });
    assert.equal(fs.readFileSync(file, 'utf8'), 'price = "$&" + $1;\ndup();\ndup();\n');
    let state = await page.evaluate(() => window.aven.getState());
    const observations = state.conversations.find(c => c.id === 'edit').messages.filter(m => m.role === 'observation').map(m => m.content);
    assert.ok(observations.some(o => o.includes('plusieurs fois')), 'ambiguous old_text must be refused');

    await page.evaluate(({ model }) => window.aven.run({ conversationId: 'wait', model, text: 'Attends une heure' }), { model });
    state = await page.evaluate(() => window.aven.getState());
    const waiting = state.conversations.find(c => c.id === 'wait').run;
    assert.equal(waiting.status, 'retry_wait');
    assert.equal(waiting.sleeping, true);
    assert.ok(waiting.retryAt > Date.now() + 3500000);

    // The slot is free: a keyless local OpenAI-compatible model runs while offline.
    await page.evaluate(() => window.aven.run({ conversationId: 'local', model: 'cloud::k::llama', text: 'Bonjour' }));
    state = await page.evaluate(() => window.aven.getState());
    const local = state.conversations.find(c => c.id === 'local');
    assert.equal(local.run.status, 'completed');
    assert.ok(local.messages.some(m => m.role === 'assistant' && m.content === 'Réponse du serveur local.'));
    const requests = await app.evaluate(() => global.cloudRequests);
    assert.equal(requests.length, 1);
    assert.ok(!('Authorization' in requests[0].headers), 'no empty bearer token for keyless servers');

    // A scheduled wake-up resumes the sleeping task and records the wait result.
    await page.evaluate(({ model }) => window.aven.run({ conversationId: 'nap', model, text: 'Attends 31 s' }), { model });
    let nap;
    for (let i = 0; i < 90; i++) {
      state = await page.evaluate(() => window.aven.getState());
      nap = state.conversations.find(c => c.id === 'nap');
      if (nap.run?.status === 'completed') break;
      await new Promise(r => setTimeout(r, 1000));
    }
    assert.equal(nap.run.status, 'completed');
    assert.ok(nap.messages.some(m => m.role === 'action' && m.content.startsWith('Fin de l’attente programmée')));
    assert.ok(nap.run.messages.some(m => m.role === 'tool' && m.tool_call_id === 'n1'));
    assert.ok(nap.messages.some(m => m.role === 'assistant' && m.content === 'Réveillé.'));

    await page.evaluate(() => window.aven.stop('wait'));
    console.log('P0 : remplacement littéral, old_text unique, attente non bloquante et serveur local sans clé hors ligne vérifiés.');
  } finally {
    if (app) await app.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch(e => { console.error(e); process.exit(1); });
