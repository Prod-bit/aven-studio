const fs = require('node:fs/promises');
const {createWriteStream} = require('node:fs');
const {Readable} = require('node:stream');
const {pipeline} = require('node:stream/promises');

// A strong validator is required before appending bytes from a previous request.
function strongEtag(value) { return typeof value === 'string' && /^"[^"\r\n]+"$/.test(value) ? value : null; }
async function readJson(file) { try { return JSON.parse(await fs.readFile(file,'utf8')); } catch { return null; } }
async function downloadModel({url, destination, onProgress=()=>{}, request=fetch}) {
  const part=destination+'.part', metaPath=part+'.json';
  const meta=await readJson(metaPath);
  let size=0;
  try { const stat=await fs.lstat(part); if (!stat.isFile() || stat.isSymbolicLink()) throw Error('Fichier temporaire invalide.'); size=stat.size; } catch(e) { if(e.code!=='ENOENT')throw e; }
  let resume=Boolean(size && meta?.url===url && strongEtag(meta.etag) && (!meta.total || size<meta.total));
  let response=await request(url, resume?{headers:{Range:`bytes=${size}-`,'If-Range':meta.etag}}:{});
  if (!response.ok || !response.body) throw Error(`Téléchargement impossible : ${response.status} (modèle privé ou sous accès conditionnel ?)`);
  if (resume) {
    const range=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get('content-range')||'');
    const valid=response.status===206 && range && Number(range[1])===size && Number(range[2])>=size && Number(range[2])+1===Number(range[3]) && strongEtag(response.headers.get('etag'))===meta.etag && (!meta.total || Number(range[3])===meta.total);
    if (!valid) {
      await response.body.cancel().catch(()=>{});
      resume=false;
      response=await request(url);
      if(!response.ok||!response.body)throw Error(`Téléchargement impossible : ${response.status}.`);
    }
  }
  if (!resume && response.status!==200) { await response.body.cancel().catch(()=>{}); throw Error('Réponse de téléchargement inattendue.'); }
  const start=resume?size:0;
  const range=resume?/^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get('content-range')||''):null;
  const length=Number(response.headers.get('content-length'))||0;
  const total=range?Number(range[3]):length;
  const etag=strongEtag(response.headers.get('etag'));
  const metadata={url,etag,total};
  // Discard unverified partial bytes before associating a new validator with the file.
  // A crash between these operations must never leave old bytes under a new ETag.
  if (!resume) await fs.writeFile(part,'',{mode:0o600});
  await fs.writeFile(metaPath+'.tmp',JSON.stringify(metadata),{mode:0o600});
  await fs.rename(metaPath+'.tmp',metaPath);
  let received=start,lastUpdate=0;
  const stream=Readable.fromWeb(response.body);
  stream.on('data',chunk=>{received+=chunk.length;if(Date.now()-lastUpdate>250){lastUpdate=Date.now();onProgress({received,total,resumed:start>0});}});
  await pipeline(stream,createWriteStream(part,{flags:'a',mode:0o600}));
  if ((length && received-start!==length) || (total && received!==total)) throw Error('Téléchargement incomplet. Réessayez pour reprendre.');
  const handle=await fs.open(part,'r'); const magic=Buffer.alloc(4);
  try {await handle.read(magic,0,4,0);} finally {await handle.close();}
  if(magic.toString()!=='GGUF') {await fs.rm(part,{force:true});await fs.rm(metaPath,{force:true});throw Error('Le fichier téléchargé n’est pas un GGUF valide.');}
  await fs.rename(part,destination);
  await fs.rm(metaPath,{force:true});
  onProgress({received,total,resumed:start>0});
  return destination;
}
module.exports={downloadModel,strongEtag};
