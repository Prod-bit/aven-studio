const {WebContentsView}=require('electron');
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
 async inspect(){return this.eval(`(()=>{const elements=[...document.querySelectorAll('a[href],button,input,textarea,select,[role="button"]')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&getComputedStyle(e).visibility!=='hidden'}).slice(0,80);window.__avenTargets=elements;return JSON.stringify({url:location.href,title:document.title,text:document.body.innerText.slice(0,9000),elements:elements.map((e,index)=>({index,role:e.tagName,text:(e.innerText||e.getAttribute('aria-label')||e.placeholder||'').slice(0,120)}))})})()`)}
 async call(name,args){if(name==='browser_navigate')return this.navigate(args.url);if(name==='browser_search')return this.navigate('https://www.google.com/search?q='+encodeURIComponent(args.query));if(name==='browser_inspect')return this.inspect();if(!Number.isInteger(args.index)||args.index<0||args.index>=80)throw Error('Index invalide');if(name==='browser_click')return this.eval(`(()=>{const e=window.__avenTargets?.[${args.index}];if(!e||!e.isConnected)throw Error('Inspect the page again');e.scrollIntoView({block:'center'});e.click();return 'Click dispatched; inspect the result.'})()`);if(name==='browser_type'){if(typeof args.text!=='string'||args.text.length>10000)throw Error('Texte invalide');return this.eval(`(()=>{const e=window.__avenTargets?.[${args.index}];if(!e||!e.isConnected||!['INPUT','TEXTAREA'].includes(e.tagName))throw Error('Inspect the page again');e.focus();const p=e.tagName==='INPUT'?HTMLInputElement.prototype:HTMLTextAreaElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,${JSON.stringify(args.text)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return 'Field filled.'})()`)}throw Error('Outil navigateur inconnu')}
 show(bounds){this.view.setBounds(bounds);this.view.setVisible(true)}
 hide(){this.view.setVisible(false)}
 close(){if(!this.view.webContents.isDestroyed()){if(!this.window.isDestroyed())this.window.contentView.removeChildView(this.view);this.view.webContents.close()}}
}
module.exports={SubagentBrowser};
