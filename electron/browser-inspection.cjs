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
  for(let i=0;i<roots.length&&i<150;i++) {
    for(const element of roots[i].querySelectorAll('*')) {
      if(element.shadowRoot&&roots.length<150)roots.push(element.shadowRoot);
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

  // Collect text across main document AND open Shadow DOM roots (Reddit, modern web components)
  const textParts=[];
  const mainText=(document.body?.innerText||'').trim();
  if(mainText)textParts.push(mainText);
  const seenChunks=new Set([mainText]);
  for(let i=1;i<roots.length;i++) {
    try {
      const host=roots[i].host;
      if(host&&host.closest?.('[aria-hidden="true"]'))continue;
      const st=(roots[i].textContent||'').replace(/\s+/g,' ').trim();
      if(st&&st.length>20&&!seenChunks.has(st)&&!mainText.includes(st.slice(0,60))) {
        seenChunks.add(st);
        textParts.push(st);
      }
    } catch {}
  }
  const text=textParts.join('\n\n');

  const headings=[];
  for(let i=0;i<roots.length&&headings.length<40;i++) {
    for(const e of roots[i].querySelectorAll('h1,h2,h3,[role="heading"]')) {
      const h=(e.innerText||e.textContent||e.getAttribute('aria-label')||'').replace(/\s+/g,' ').trim().slice(0,160);
      if(h&&!headings.includes(h))headings.push(h);
      if(headings.length>=40)break;
    }
  }

  // Extract top visible meaningful links & images so the agent understands rich media pages
  const links=[];
  const seenHref=new Set();
  for(const e of all) {
    if(e.tagName==='A'&&e.href&&/^https?:\/\//i.test(e.href)&&!seenHref.has(e.href)) {
      const label=(e.innerText||e.getAttribute('aria-label')||'').replace(/\s+/g,' ').trim().slice(0,100);
      if(label) {
        seenHref.add(e.href);
        links.push({text:label,url:e.href});
        if(links.length>=25)break;
      }
    }
  }

  const images=[];
  const seenImg=new Set();
  for(let i=0;i<roots.length&&images.length<15;i++) {
    for(const img of roots[i].querySelectorAll('img')) {
      const src=img.currentSrc||img.src||'';
      if(!/^https?:\/\//i.test(src)||seenImg.has(src))continue;
      const r=img.getBoundingClientRect();
      if(r.width<32||r.height<32)continue;
      seenImg.add(src);
      images.push({alt:(img.alt||img.getAttribute('aria-label')||'').trim().slice(0,140),url:src,width:Math.round(r.width),height:Math.round(r.height)});
      if(images.length>=15)break;
    }
  }

  return JSON.stringify({
    url:location.href,
    title:document.title,
    scrollY:Math.round(window.scrollY),
    maxScrollY:Math.max(0,document.documentElement.scrollHeight-window.innerHeight),
    totalTextLength:text.length,
    text:text.slice(offset,offset+textLimit),
    nextOffset:text.length>offset+textLimit?offset+textLimit:null,
    headings,
    links,
    images,
    elementsOffset,
    nextElementsOffset:all.length>elementsOffset+limit?elementsOffset+limit:null,
    elementsClipped:clipped,
    elements:elements.map((e,index)=>{const data=JSON.parse(fingerprint(e));return {index,tag:data.tag,role:data.role||undefined,text:data.name,href:data.href||undefined,type:data.type||undefined,disabled:data.disabled,expanded:e.getAttribute('aria-expanded')||undefined}})
  });
}
function inspectionScript({ targetKey, offset = 0, elementsOffset = 0, limit = 80, textLimit = 14000 }) {
  return `(${inspectPage.toString()})(${JSON.stringify({targetKey,offset,elementsOffset,limit,textLimit})},(${targetFingerprint.toString()}))`;
}
function validateTargetScript(targetKey,index) {
  return `(()=>{const e=window[${JSON.stringify(targetKey)}]?.[${index}],m=window[${JSON.stringify(targetKey+'Meta')}];return !!(e&&e.isConnected&&m&&m.url===location.href&&m.fingerprints[${index}]===(${targetFingerprint.toString()})(e))})()`;
}
async function assertTarget(evaluate,targetKey,index) {
  if (!await evaluate(validateTargetScript(targetKey,index))) throw Error('La page ou cet élément a changé : inspectez-la à nouveau.');
}

// Detect Google Docs / Sheets / Slides URLs and build their authenticated plain-text export URL
function googleWorkspaceExportUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.hostname !== 'docs.google.com') return null;
    const docMatch = u.pathname.match(/\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/);
    if (docMatch) return { kind: 'google-doc', id: docMatch[1], exportUrl: `https://docs.google.com/document/d/${docMatch[1]}/export?format=txt` };
    const sheetMatch = u.pathname.match(/\/spreadsheets\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/);
    if (sheetMatch) return { kind: 'google-sheet', id: sheetMatch[1], exportUrl: `https://docs.google.com/spreadsheets/d/${sheetMatch[1]}/export?format=csv` };
    const slideMatch = u.pathname.match(/\/presentation\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/);
    if (slideMatch) return { kind: 'google-slides', id: slideMatch[1], exportUrl: `https://docs.google.com/presentation/d/${slideMatch[1]}/export?format=txt` };
  } catch {}
  return null;
}

module.exports={inspectionScript,assertTarget,googleWorkspaceExportUrl};
