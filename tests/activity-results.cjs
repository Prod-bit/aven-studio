const {_electron} = require('playwright-core');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aven-result-'));
  const data = path.join(tmp, 'data'), project = path.join(tmp, 'project');
  fs.mkdirSync(path.join(data, 'models'), {recursive:true}); fs.mkdirSync(project);
  const model = path.join(data, 'models', 'test.gguf'), bin = path.join(tmp, 'server');
  fs.writeFileSync(model, 'fake'); fs.writeFileSync(bin, '#!/bin/sh\nsleep 30\n', {mode:0o755});
  const file = 'A'.repeat(7500) + 'RESULTAT_A_RETRIEVER' + 'B'.repeat(3000);
  fs.writeFileSync(path.join(project, 'long.txt'), file);
  fs.writeFileSync(path.join(data, 'aven-data.json'), JSON.stringify({projects:[{id:'p',name:'Test',path:project}],model,conversations:[{id:'c',projectId:'p',title:'Test',messages:[]}],settings:{autoResume:false}}));
  let app;
  try {
    app = await _electron.launch({args:['.'],env:{...process.env,AVEN_USER_DATA:data,AVEN_LLAMA_SERVER:bin}});
    await app.evaluate(() => {
      global.resultTest = {n:0, seen:false};
      global.fetch = async (uri, options={}) => {
        if (/\/(health|props)$/.test(String(uri))) return new Response('{}');
        const body = JSON.parse(options.body); const n = global.resultTest.n++;
        let msg;
        if (n === 0) msg = {role:'assistant',content:null,tool_calls:[{id:'read',type:'function',function:{name:'project_read',arguments:JSON.stringify({path:'long.txt'})}}]};
        else if (n === 1) {
          const response = body.messages.find(m => m.tool_call_id === 'read').content;
          const id = response.match(/result_id ([a-f0-9-]+)/)?.[1];
          if (!id || !response.includes('truncated')) throw Error('No retrievable result');
          msg = {role:'assistant',content:null,tool_calls:[{id:'next',type:'function',function:{name:'task_read_result',arguments:JSON.stringify({result_id:id,offset:5000})}}]};
        } else {
          global.resultTest.seen = body.messages.some(m => m.tool_call_id === 'next' && m.content.includes('RESULTAT_A_RETRIEVER'));
          msg = {role:'assistant',content:'Lecture terminée.'};
        }
        return new Response(JSON.stringify({choices:[{message:msg}]}),{status:200});
      };
    });
    const page = await app.firstWindow(); await page.getByText('Nouvelle conversation').first().waitFor();
    await page.evaluate(({model}) => window.aven.run({conversationId:'c',model,text:'Lis le fichier'}), {model});
    const outcome = await app.evaluate(() => global.resultTest);
    const state = await page.evaluate(() => window.aven.getState());
    const observation = state.conversations[0].messages.find(m => m.role === 'observation' && m.toolName === 'project_read');
    assert.equal(observation.content, file); assert.ok(outcome.seen, 'Le modèle doit pouvoir lire la suite du résultat');
    await page.locator('.ag-group-toggle').first().click();
    await page.getByRole('button', { name: /Analysé/ }).click();
    await page.getByRole('button', { name: /Afficher la suite/ }).click();
    assert.ok(await page.locator('.ag-step-detail').first().innerText().then(s => s.includes('RESULTAT_A_RETRIEVER')), 'La suite doit être lisible dans le journal');
    console.log('Résultat complet enregistré et suite accessible au modèle.');
  } finally { if (app) await app.close(); fs.rmSync(tmp,{recursive:true,force:true}); }
})().catch(e=>{console.error(e);process.exit(1)});
