const {spawn}=require('node:child_process');
const path=require('node:path');
function createComputerUse({app,screen,desktopCapturer,dialog,window,emit=()=>{},nativeCall}) {
  let session=null;
  // AVEN_COMPUTER_HELPER replaces the native bridge in development builds only
  // (used by UI tests, which cannot grant macOS Accessibility to Electron).
  const helper=()=>app.isPackaged?path.join(process.resourcesPath,'computer','aven-computer'):(process.env.AVEN_COMPUTER_HELPER||path.join(app.getAppPath(),'vendor','computer','aven-computer'));
  function callNative(payload,signal) {
    if(nativeCall)return nativeCall(payload,signal);
    return new Promise((resolve,reject)=>{
      if(signal?.aborted)return reject(Error('Contrôle arrêté.'));
      const child=spawn(helper(),[],{stdio:['pipe','pipe','pipe'],signal});let out='',err='',done=false;
      const timer=setTimeout(()=>{child.kill();finish(Error('Le contrôle macOS ne répond pas.'));},8000);
      function finish(error,value){if(done)return;done=true;clearTimeout(timer);error?reject(error):resolve(value)}
      child.on('error',e=>finish(Error(e.name==='AbortError'?'Contrôle arrêté.':`Pont macOS indisponible : ${e.message}`)));
      child.stdout.on('data',chunk=>{out+=chunk;if(out.length>500000){child.kill();finish(Error('Réponse macOS trop volumineuse.'));}});
      child.stderr.on('data',chunk=>{err+=String(chunk).slice(0,2000)});
      child.on('close',code=>{if(code!==0)return finish(Error(`Pont macOS interrompu : ${err.slice(0,200)}`));try{const result=JSON.parse(out);if(!result.ok)throw Error(result.error||'Action impossible.');finish(null,result)}catch(e){finish(e)}});
      child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(payload));
    });
  }
  const publicStatus=()=>session?{active:true,conversationId:session.conversationId,displayId:session.displayId,lastAction:session.lastAction,pointer:session.pointer||null}:{active:false};
  const notify=()=>emit('computer:state',publicStatus());
  function stop(){if(session){const previous=session;session=null;previous.controller.abort();notify();}return publicStatus()}
  const displays=()=>screen.getAllDisplays().map((d,i)=>({id:String(d.id),label:`Écran ${i+1} · ${d.bounds.width} × ${d.bounds.height}`,primary:d.id===screen.getPrimaryDisplay().id}));
  function authorizedBounds(current,result){
    const display=screen.getAllDisplays().find(d=>String(d.id)===current.displayId);if(!display)throw Error('Écran déconnecté.');
    const b=display.bounds,first=result.elements?.[0]?.frame;
    if(!first || first.x>=b.x+b.width || first.y>=b.y+b.height || first.x+first.width<=b.x || first.y+first.height<=b.y)throw Error('La fenêtre active n’est pas visible sur l’écran autorisé.');
    return b;
  }
  async function frame(current) {
    if(!current||current!==session||current.controller.signal.aborted)throw Error('Activez le contrôle de l’ordinateur dans le panneau.');
    const display=screen.getAllDisplays().find(d=>String(d.id)===current.displayId);
    if(!display){stop();throw Error('L’écran sélectionné est déconnecté.');}
    const width=Math.min(1280,display.size.width),height=Math.max(1,Math.round(width*display.size.height/display.size.width));
    const sources=await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width,height},fetchWindowIcons:false});
    if(current!==session)throw Error('Contrôle arrêté.');
    const source=sources.find(s=>String(s.display_id)===current.displayId);
    if(!source || source.thumbnail.isEmpty())throw Error('Capture indisponible. Autorisez l’enregistrement de l’écran dans les réglages macOS.');
    return {dataUrl:'data:image/jpeg;base64,'+source.thumbnail.toJPEG(72).toString('base64'),width:source.thumbnail.getSize().width,height:source.thumbnail.getSize().height};
  }
  async function start(conversationId,displayId){
    if(!conversationId||!displays().some(d=>d.id===String(displayId)))throw Error('Sélectionnez une conversation et un écran.');
    const choice=await dialog.showMessageBox(window(),{type:'warning',title:'Contrôle de l’ordinateur',message:'Autoriser le contrôle de cet écran pour cette conversation ?',detail:'L’agent pourra voir cet écran, lire les éléments accessibles et cliquer ou saisir du texte. Les captures demandées peuvent être transmises au modèle sélectionné. Vous pouvez arrêter le contrôle à tout moment.',buttons:['Annuler','Autoriser pour cette conversation'],defaultId:0,cancelId:0,noLink:true});
    if(choice.response!==1)return publicStatus();
    stop();const current={conversationId,displayId:String(displayId),lastAction:'Session autorisée',controller:new AbortController()};session=current;
    try{const permissions=await callNative({action:'probe'},current.controller.signal);if(!permissions.accessibility)throw Error('Autorisez Aven et son pont natif dans Accessibilité dans les réglages macOS.');await frame(current);notify();return publicStatus()}catch(e){if(session===current)stop();throw e}
  }
  async function act(conversationId,name,args={},signal){
    const current=session;
    if(!current||current.conversationId!==conversationId)throw Error('Activez le contrôle de l’ordinateur pour cette conversation dans le panneau.');
    const combined=signal?AbortSignal.any([signal,current.controller.signal]):current.controller.signal;
    if(combined.aborted)throw Error('Contrôle arrêté.');
    if(name!=='computer_click'&&name!=='computer_scroll')current.pointer=null;
    current.lastAction=({computer_screenshot:'Capture de l’écran',computer_inspect:'Lecture des éléments accessibles',computer_click:'Clic sur l’écran',computer_scroll:'Défilement',computer_key:'Touche du clavier',computer_type:'Saisie de texte'})[name]||'Action ordinateur';notify();
    if(name==='computer_screenshot')return frame(current);
    if(name==='computer_inspect') {
      const result=await callNative({action:'inspect'},combined);
      const b=authorizedBounds(current,result);
      result.elements=result.elements.filter(e=>{const f=e.frame;return f && f.x<b.x+b.width && f.y<b.y+b.height && f.x+f.width>b.x && f.y+f.height>b.y}).map(e=>({...e,frame:{x:(e.frame.x-b.x)/b.width,y:(e.frame.y-b.y)/b.height,width:e.frame.width/b.width,height:e.frame.height/b.height}}));
      return result;
    }
    if(name==='computer_click'||name==='computer_scroll'){
      const x=Number(args.x),y=Number(args.y);if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>1||y<0||y>1)throw Error('Coordonnées normalisées invalides.');
      const d=screen.getAllDisplays().find(d=>String(d.id)===current.displayId);if(!d)throw Error('Écran déconnecté.');
      const amount=Number(args.amount);
      if(name==='computer_scroll'&&(!Number.isInteger(amount)||!amount||Math.abs(amount)>1200))throw Error('Distance de défilement invalide.');
      current.pointer={x,y};notify();
      const approval=await dialog.showMessageBox(window(),{type:'question',title:'Action de l’agent',message:name==='computer_click'?'Autoriser ce clic sur l’écran ?':'Autoriser ce défilement ?',detail:`Position : ${Math.round(x*100)} %, ${Math.round(y*100)} %.${name==='computer_scroll'?` ${amount>0?'Vers le bas':'Vers le haut'} sur ${Math.abs(amount)} pixels.`:''} Vérifiez l’action dans le panneau avant d’autoriser.`,buttons:['Refuser','Autoriser'],defaultId:0,cancelId:0,noLink:true});
      if(combined.aborted||current!==session)throw Error('Contrôle arrêté.');
      if(approval.response!==1)throw Error('Action refusée.');
      return callNative({action:name==='computer_click'?'click':'scroll',x:d.bounds.x+x*d.bounds.width,y:d.bounds.y+y*d.bounds.height,...(name==='computer_scroll'?{amount}:{})},combined);
    }
    if(name==='computer_type'||name==='computer_key'){
      const text=String(args.text||''),key=String(args.key||'');
      if(name==='computer_type'&&(!text||text.length>4000))throw Error('Texte invalide ou trop long.');
      if(name==='computer_key'&&!['enter','tab','escape','backspace','up','down','left','right'].includes(key))throw Error('Touche non autorisée.');
      const target=await callNative({action:'foreground'},combined);
      const inspection=await callNative({action:'inspect'},combined);
      if(inspection.pid!==target.pid)throw Error('L’application active a changé. Réessayez.');
      authorizedBounds(current,inspection);
      const approval=await dialog.showMessageBox(window(),{type:'question',title:'Saisie de l’agent',message:`Autoriser ${name==='computer_key'?'la touche':'la saisie'} dans ${target.application || 'l’application active'} ?`,detail:name==='computer_key'?`Touche : ${key}`:`${text.slice(0,500)}${text.length>500?'\n… texte tronqué dans l’aperçu':''}\n\n${text.length} caractères. Ne validez pas de données sensibles ou non demandées.`,buttons:['Refuser','Autoriser'],defaultId:0,cancelId:0,noLink:true});
      if(combined.aborted||current!==session)throw Error('Contrôle arrêté.');
      if(approval.response!==1)throw Error('Saisie refusée.');
      await callNative({action:'activate',pid:target.pid},combined);
      return callNative(name==='computer_key'?{action:'key',key,pid:target.pid}:{action:'type',text,pid:target.pid},combined);
    }
    throw Error('Action ordinateur inconnue.');
  }
  return {start,stop,displays,status:publicStatus,frame:(conversationId)=>{
    if(!session || session.conversationId!==conversationId)throw Error('Aucune session autorisée pour cette conversation.');
    return frame(session);
  },act};
}
module.exports={createComputerUse};
