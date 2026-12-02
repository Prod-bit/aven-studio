const {WebContentsView}=require('electron');
const {cursorScript}=require('./browser-cursor.cjs');
class SubagentBrowser {
 constructor({id,window,emit=()=>{}}){
  this.id=id;this.window=window;this.emit=emit;this.view=new WebContentsView({webPreferences:{partition:`persist:aven-subagent-${id}`,sandbox:true,contextIsolation:true,nodeIntegration:false}});
  window.contentView.addChildView(this.view);this.view.setBounds({x:0,y:0,width:1000,height:750});this.view.setVisible(false);
  this.view.webContents.session.setPermissionRequestHandler((_w,_p,cb)=>cb(false));
  this.view.webContents.setWindowOpenHandler(({url})=>{this.navigate(url).catch(()=>{});return {action:'deny'}});
  this.view.webContents.on('will-navigate',(e,url)=>{try{this.url(url)}catch{e.preventDefault()}});
  for(const name of ['did-navigate','page-title-updated','did-stop-loading'])this.view.webContents.on(name,()=>emit({id,url:this.view.webContents.getURL(),title:this.view.webContents.getTitle()}));
 }
 url(value){const url=new URL(value);if(!['https:','http:'].includes(url.protocol))throw Error('Adresse HTTP ou HTTPS requise');return url.href}
 async navigate(url){await this.view.webContents.loadURL(this.url(url));return this.inspect()}
 eval(code){return this.view.webContents.executeJavaScriptInIsolatedWorld(1100,[{code}])}
 async inspect(){const out=await this.eval(`(()=>{const elements=[...document.querySelectorAll('a[href],button,input,textarea,select,[role="button"],[role="link"]')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&getComputedStyle(e).visibility!=='hidden'}).slice(0,80);window.__avenTargets=elements;return JSON.stringify({url:location.href,title:document.title,scrollY:Math.round(window.scrollY),maxScrollY:Math.max(0,document.documentElement.scrollHeight-window.innerHeight),text:document.body.innerText.slice(0,9000),elements:elements.map((e,index)=>({index,role:e.tagName,text:(e.innerText||e.getAttribute('aria-label')||e.placeholder||'').slice(0,120)}))})})()`);await this.eval(cursorScript({x:Math.round(500),y:Math.round(240),label:'Sous-agent · Lecture'})).catch(()=>{});return out}
 async call(name,args){
  if(name==='browser_navigate')return this.navigate(args.url);
  if(name==='browser_search')return this.navigate('https://www.google.com/search?q='+encodeURIComponent(args.query));
  if(name==='browser_inspect')return this.inspect();
  if(name==='browser_scroll'){const dir=String(args.direction||'down');const amt=Math.max(120,Math.min(2000,Number(args.amount)||600));await this.eval(cursorScript({x:500,y:dir==='up'?220:520,label:'Sous-agent · Défilement'})).catch(()=>{});await this.eval(`(()=>{if(${JSON.stringify(dir)}==='top')window.scrollTo({top:0,behavior:'smooth'});else if(${JSON.stringify(dir)}==='bottom')window.scrollTo({top:document.body.scrollHeight,behavior:'smooth'});else window.scrollBy({top:${dir==='up'?-amt:amt},behavior:'smooth'})})()`);await new Promise(r=>setTimeout(r,350));return this.inspect()}
  if(name==='browser_press_enter'){this.view.webContents.sendInputEvent({type:'keyDown',keyCode:'Enter'});this.view.webContents.sendInputEvent({type:'keyUp',keyCode:'Enter'});await new Promise(r=>setTimeout(r,900));return 'Enter pressed'}
  if(!Number.isInteger(args.index)||args.index<0||args.index>=80)throw Error('Index invalide');
  const rect=await this.eval(`(()=>{const e=window.__avenTargets?.[${args.index}];if(!e||!e.isConnected)return null;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}})()`);
  if(rect)await this.eval(cursorScript({x:rect.left+rect.width/2,y:rect.top+rect.height/2,rect,label:name==='browser_click'?'Sous-agent · Clic':'Sous-agent · Saisie',click:name==='browser_click'})).catch(()=>{});
  if(name==='browser_click')return this.eval(`(()=>{const e=window.__avenTargets?.[${args.index}];if(!e||!e.isConnected)throw Error('Inspect the page again');e.click();return 'Click dispatched; inspect the result.'})()`);
  if(name==='browser_type'){if(typeof args.text!=='string'||args.text.length>10000)throw Error('Texte invalide');return this.eval(`(()=>{const e=window.__avenTargets?.[${args.index}];if(!e||!e.isConnected||!['INPUT','TEXTAREA'].includes(e.tagName))throw Error('Inspect the page again');e.focus();const p=e.tagName==='INPUT'?HTMLInputElement.prototype:HTMLTextAreaElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,${JSON.stringify(args.text)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return 'Field filled.'})()`)}
  throw Error('Outil navigateur inconnu');
 }
 show(bounds){this.view.setBounds(bounds);this.view.setVisible(true)}
 hide(){this.view.setVisible(false)}
 close(){if(!this.view.webContents.isDestroyed()){if(!this.window.isDestroyed())this.window.contentView.removeChildView(this.view);this.view.webContents.close()}}
}
module.exports={SubagentBrowser};
