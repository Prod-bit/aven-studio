const assert=require('node:assert/strict');const {readInference}=require('../electron/inference-stream.cjs');
(async()=>{
 const events=[{choices:[{delta:{content:'Réponse ',tool_calls:[{index:0,id:'call-1',function:{name:'project_read',arguments:'{"pa'}}]}}]},{choices:[{delta:{content:'vérifiée',tool_calls:[{index:0,function:{arguments:'th":"README.md"}'}}]},finish_reason:'tool_calls'}]},{choices:[],usage:{prompt_tokens:120,completion_tokens:20}}];
 const bytes=new TextEncoder().encode(events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join('')+'data: [DONE]\n\n');let i=0,updates=[];
 const response=new Response(new ReadableStream({pull(c){if(i>=bytes.length){c.close();return}c.enqueue(bytes.slice(i,i+3));i+=3}}),{headers:{'content-type':'text/event-stream'}});
 const result=await readInference(response,p=>updates.push(p));assert.equal(result.choices[0].message.content,'Réponse vérifiée');assert.equal(result.choices[0].message.tool_calls[0].function.arguments,'{"path":"README.md"}');assert.equal(result.usage.completion_tokens,20);assert.ok(updates.length);
 await assert.rejects(readInference(new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n',{headers:{'content-type':'text/event-stream'}})),/interrompu/);
 console.log('Flux fragmenté UTF-8, outils, compteurs et interruption vérifiés');
})().catch(e=>{console.error(e);process.exit(1)});
