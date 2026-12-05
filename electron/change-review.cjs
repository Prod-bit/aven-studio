const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {changePreview}=require('./file-approval.cjs');
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const key=(projectId,target)=>hash(projectId+'\0'+target);
function createChangeReview(base) {
  const dir=path.join(base,'change-review');
  async function prepare(projectId,target,before,after,mode) {
    await fs.mkdir(dir,{recursive:true,mode:0o700});
    const id=crypto.randomUUID(),record={id,projectId,target,key:key(projectId,target),before,afterHash:hash(after),mode,status:'pending',at:Date.now()};
    const filename=path.join(dir,id+'.json');
    await fs.writeFile(filename,JSON.stringify(record),{flag:'wx',mode:0o600});
    return {id,filename,record};
  }
  async function commit(change) {
    const stat=await fs.lstat(change.record.target);
    change.record.status='applied';change.record.dev=stat.dev;change.record.ino=stat.ino;
    await fs.writeFile(change.filename+'.tmp',JSON.stringify(change.record),{mode:0o600});
    await fs.rename(change.filename+'.tmp',change.filename);
  }
  async function discard(change){await fs.rm(change.filename,{force:true});}
  async function records(projectId,target){
    let names;try{names=await fs.readdir(dir)}catch(e){if(e.code==='ENOENT')return [];throw e}
    const expected=key(projectId,target),result=[];
    for(const name of names){if(!/^[a-f0-9-]+\.json$/.test(name))continue;try{const rec=JSON.parse(await fs.readFile(path.join(dir,name),'utf8'));if(rec.key===expected&&rec.projectId===projectId&&rec.target===target&&rec.status==='applied')result.push(rec)}catch{}}
    return result.sort((a,b)=>b.at-a.at||b.id.localeCompare(a.id));
  }
  async function current(projectId,target){
    const all=await records(projectId,target);if(!all.length)return null;
    let st,content;try{st=await fs.lstat(target);if(!st.isFile()||st.isSymbolicLink()||st.size>2000000)return null;content=await fs.readFile(target)}catch(e){if(e.code==='ENOENT')return null;throw e}
    const rec=all.find(r=>r.dev===st.dev&&r.ino===st.ino&&r.afterHash===hash(content));
    return rec?{id:rec.id,created:rec.before===null,at:rec.at,preview:changePreview(rec.before,content.toString('utf8'))}:null;
  }
  async function resolve(projectId,target,id,decision){
    const available=await current(projectId,target);if(!available||available.id!==id)throw Error('Le fichier a changé depuis sa modification par Aven. Actualisez et vérifiez-le avant toute action.');
    const all=await records(projectId,target),record=all.find(r=>r.id===id);
    if(decision==='accept'){
      await fs.rm(path.join(dir,id+'.json'),{force:true});
      return;
    }
    if(decision!=='reject')throw Error('Décision invalide.');
    // Recheck identity and bytes immediately before replacing or removing the file.
    const still=await current(projectId,target);if(!still||still.id!==id)throw Error('Le fichier a changé pendant la confirmation.');
    if(record.before===null)await fs.unlink(target);
    else {
      const temp=path.join(path.dirname(target),'.aven-review-'+crypto.randomUUID()+'.tmp');
      try{await fs.writeFile(temp,record.before,{encoding:'utf8',mode:record.mode,flag:'wx'});await fs.rename(temp,target)}catch(e){await fs.rm(temp,{force:true});throw e}
      const previous=all.find(r=>r.id!==id&&r.at<=record.at&&r.afterHash===hash(Buffer.from(record.before,'utf8')));
      if(previous){const st=await fs.lstat(target);previous.dev=st.dev;previous.ino=st.ino;await fs.writeFile(path.join(dir,previous.id+'.json'),JSON.stringify(previous),{mode:0o600});}
    }
    await fs.rm(path.join(dir,id+'.json'),{force:true});
  }
  return {prepare,commit,discard,current,resolve};
}
module.exports={createChangeReview};
