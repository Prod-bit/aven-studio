// Inspection indices are scoped to this document and its most recent inspection.
function targetFingerprint(element) {
  const root=element.getRootNode();
  const labelled=(element.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean).map(id=>root.getElementById?.(id)?.textContent||'').join(' ').trim();
  const name=(element.getAttribute('aria-label')||labelled||element.labels?.[0]?.innerText||element.innerText||element.placeholder||(['button','submit'].includes(element.type)?element.value:'')||'').trim().slice(0,160);
  return JSON.stringify({tag:element.tagName,role:element.getAttribute('role')||'',name,href:element.href||'',type:element.type||'',disabled:!!element.disabled||element.getAttribute('aria-disabled')==='true'});
}
function inspectPage({ targetKey, offset, elementsOffset, limit, textLimit }, fingerprint) {
  const roots=[document], all=[], selector='a[href],button,input,textarea,select,[role="button"],[role="link"],[role="textbox"],[role="searchbox"],[contenteditable="true"]';
  let clipped=false;
  for(let i=0;i<roots.length&&i<100;i++) {
    for(const element of roots[i].querySelectorAll('*')) {
      if(element.shadowRoot&&roots.length<100)roots.push(element.shadowRoot);
      if(!element.matches(selector))continue;
      const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
      if(!rect.width||!rect.height||style.visibility==='hidden'||style.display==='none'||element.closest('[aria-hidden="true"], [inert]'))continue;
      if(all.length>=3000){clipped=true;break} all.push(element);
    }
    if(clipped)break;
  }
  const elements=all.slice(elementsOffset,elementsOffset+limit);
  window[targetKey]=elements;
  window[targetKey+'Meta']={url:location.href,fingerprints:elements.map(fingerprint)};
  const text=document.body?.innerText||'';
  const headings=[...document.querySelectorAll('h1,h2,h3,[role="heading"]')].slice(0,30).map(e=>(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,160)).filter(Boolean);
  return JSON.stringify({url:location.href,title:document.title,scrollY:Math.round(window.scrollY),maxScrollY:Math.max(0,document.documentElement.scrollHeight-window.innerHeight),text:text.slice(offset,offset+textLimit),nextOffset:text.length>offset+textLimit?offset+textLimit:null,headings,elementsOffset,nextElementsOffset:all.length>elementsOffset+limit?elementsOffset+limit:null,elementsClipped:clipped,elements:elements.map((e,index)=>{const data=JSON.parse(fingerprint(e));return {index,tag:data.tag,role:data.role||undefined,text:data.name,href:data.href||undefined,type:data.type||undefined,disabled:data.disabled,expanded:e.getAttribute('aria-expanded')||undefined}})});
}
function inspectionScript({ targetKey, offset = 0, elementsOffset = 0, limit = 80, textLimit = 4500 }) {
  return `(${inspectPage.toString()})(${JSON.stringify({targetKey,offset,elementsOffset,limit,textLimit})},(${targetFingerprint.toString()}))`;
}
function validateTargetScript(targetKey,index) {
  return `(()=>{const e=window[${JSON.stringify(targetKey)}]?.[${index}],m=window[${JSON.stringify(targetKey+'Meta')}];return !!(e&&e.isConnected&&m&&m.url===location.href&&m.fingerprints[${index}]===(${targetFingerprint.toString()})(e))})()`;
}
async function assertTarget(evaluate,targetKey,index) {
  if (!await evaluate(validateTargetScript(targetKey,index))) throw Error('La page ou cet élément a changé : inspectez-la à nouveau.');
}
module.exports={inspectionScript,assertTarget};
