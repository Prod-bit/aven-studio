// Assemble OpenAI-compatible SSE output, separating <think> / reasoning_content from final prose without executing partial tool calls.
function extractThinkBlocks(raw){
 let thinking='',content='',i=0;
 while(i<raw.length){
  const start=raw.indexOf('<think>',i);
  if(start<0){content+=raw.slice(i);break}
  content+=raw.slice(i,start);
  const end=raw.indexOf('</think>',start+7);
  if(end<0){thinking+=(thinking?'\n':'')+raw.slice(start+7);return {content:content.trimStart(),thinking:thinking.trim(),openThink:true}}
  thinking+=(thinking?'\n':'')+raw.slice(start+7,end);
  i=end+8;
 }
 return {content:thinking?content.replace(/^\s+/,'') :content,thinking:thinking.trim(),openThink:false};
}

async function readInference(response,onProgress=()=>{}) {
 if(!(response.headers.get('content-type')||'').includes('text/event-stream'))return response.json();
 const message={role:'assistant',content:''},calls=new Map();
 let rawContent='',reasoningField='',thinkStart=0,thinkEnd=0,usage,timings,buffer='',finished=false,lastUpdate=0;
 function buildSnapshot(){
  const parsed=extractThinkBlocks(rawContent);
  const combinedThinking=[reasoningField.trim(),parsed.thinking].filter(Boolean).join('\n').trim();
  const isThinking=parsed.openThink||(Boolean(reasoningField)&&!rawContent.trim()&&calls.size===0&&!finished);
  const thinkingMs=thinkStart?((isThinking?Date.now():(thinkEnd||Date.now()))-thinkStart):0;
  return {content:parsed.content,thinking:combinedThinking,thinkingMs,isThinking,toolCount:calls.size};
 }
 function event(block){
  const data=block.split('\n').filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n');
  if(!data)return;if(data==='[DONE]'){finished=true;if(thinkStart&&!thinkEnd)thinkEnd=Date.now();return}
  const chunk=JSON.parse(data);if(chunk.usage)usage=chunk.usage;if(chunk.timings)timings=chunk.timings;
  const choice=chunk.choices?.[0];if(choice?.finish_reason){finished=true;if(thinkStart&&!thinkEnd)thinkEnd=Date.now()}
  const delta=choice?.delta||{};
  const rDelta=typeof delta.reasoning_content==='string'?delta.reasoning_content:typeof delta.reasoning==='string'?delta.reasoning:'';
  if(rDelta){if(!thinkStart)thinkStart=Date.now();thinkEnd=Date.now();reasoningField+=rDelta}
  if(typeof delta.content==='string'&&delta.content){
   rawContent+=delta.content;
   const hasOpen=rawContent.includes('<think>')&&rawContent.lastIndexOf('<think>')>rawContent.lastIndexOf('</think>');
   if(hasOpen&&!thinkStart)thinkStart=Date.now();
   if(thinkStart&&(hasOpen||delta.content.includes('</think>')))thinkEnd=Date.now();
  }
  for(const part of delta.tool_calls||[]){
   if(!Number.isInteger(part.index)||part.index<0||part.index>128)throw Error('Index d’outil invalide');
   const call=calls.get(part.index)||{id:'',type:'function',function:{name:'',arguments:''}};
   if(part.id)call.id=part.id;if(part.function?.name)call.function.name+=part.function.name;if(part.function?.arguments)call.function.arguments+=part.function.arguments;
   calls.set(part.index,call);
  }
  if(Date.now()-lastUpdate>60){onProgress(buildSnapshot());lastUpdate=Date.now()}
 }
 const reader=response.body.getReader(),decoder=new TextDecoder();
 try{while(true){const {done,value}=await reader.read();if(done)break;buffer=(buffer+decoder.decode(value,{stream:true})).replace(/\r\n/g,'\n');let i;while((i=buffer.indexOf('\n\n'))>=0){event(buffer.slice(0,i));buffer=buffer.slice(i+2)}if(buffer.length>2000000)throw Error('Flux trop volumineux')}buffer+=decoder.decode();if(buffer.trim())event(buffer);if(!finished)throw Error('Flux interrompu avant la fin de la réponse');}finally{reader.releaseLock()}
 const finalSnap=buildSnapshot();
 message.content=finalSnap.content;
 if(finalSnap.thinking){message.thinking=finalSnap.thinking;message.thinkingMs=finalSnap.thinkingMs}
 if(calls.size){message.tool_calls=[...calls.entries()].sort((a,b)=>a[0]-b[0]).map(([,c])=>c);if(message.tool_calls.some(c=>!c.id||!c.function.name))throw Error('Appel d’outil incomplet')}
 onProgress(finalSnap);return {choices:[{message}],usage,timings};
}
module.exports={readInference,extractThinkBlocks};
