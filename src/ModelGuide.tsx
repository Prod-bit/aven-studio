import React from 'react';

type LocalModel = { name: string; path: string; size: number; cloud?: boolean; format?: string; localService?: string; source?: string; vision?: boolean; projectorCandidate?: boolean; contextLimit?: number };
type Use = 'code' | 'agent' | 'conversation' | 'vision';
const uses: Array<{id:Use;label:string;query:string;note:string}> = [
  {id:'code',label:'Code',query:'coder',note:'Un modèle instruct spécialisé en code est une piste ; son utilisation des outils doit être vérifiée.'},
  {id:'agent',label:'Agent et outils',query:'instruct',note:'Choisissez un modèle instruct compatible avec les appels d’outils ; la taille seule ne garantit pas cette fonction.'},
  {id:'conversation',label:'Conversation',query:'instruct',note:'Un modèle instruct compact est généralement un bon point de départ pour discuter.'},
  {id:'vision',label:'Images',query:'vision',note:'Pour analyser une image, il faut un modèle vision compatible et, en GGUF, son projecteur mmproj correspondant.'},
];
const gib=(n:number)=>(n/1024**3).toFixed(1);
export function modelSizeAdvice(size?:number,ram?:number):string {
  if(!size||!ram)return 'Mémoire et vitesse à vérifier';
  const ratio=size/ram;
  if(ratio>=.8)return 'Risque élevé de manque de mémoire ou de ralentissement';
  if(ratio>=.55)return 'Modèle volumineux : risque de ralentissement si la mémoire manque';
  return 'Taille de départ raisonnable ; vitesse réelle à mesurer';
}
export function ModelGuide({ram,arch,models,offline,onSearch,onChoose,onSelect}:{ram?:number;arch?:string;models:LocalModel[];offline?:boolean;onSearch:(query:string)=>void;onChoose:(repo:string)=>void;onSelect:(path:string)=>void}) {
  const [selected,setSelected]=React.useState<Use|null>(null);
  const compact=!ram||ram<12*1024**3;
  const suggestion=selected==='code'?{label:compact?'Qwen2.5 Coder 3B':'Qwen2.5 Coder 7B',repo:compact?'Qwen/Qwen2.5-Coder-3B-Instruct-GGUF':'Qwen/Qwen2.5-Coder-7B-Instruct-GGUF'}:selected==='vision'?{label:'Qwen2.5 VL 3B',repo:'ggml-org/Qwen2.5-VL-3B-Instruct-GGUF'}:selected?{label:'Qwen2.5 Instruct 3B',repo:'Qwen/Qwen2.5-3B-Instruct-GGUF'}:null;
  const installed=models.filter(m=>!m.cloud&&m.size>0&&(!ram||m.size<ram*.6)).filter(m=>selected==='code'?/coder|code/i.test(m.name):selected==='vision'?m.vision===true||m.projectorCandidate===true:selected!==null).sort((a,b)=>a.size-b.size).slice(0,3);
  return <section className="model-guide" aria-label="Guide de choix d’un modèle">
    <strong>Choisir pour votre Mac</strong>
    <p>{ram?`${gib(ram)} Gio de mémoire totale`:'Mémoire non détectée'}{arch?` · ${arch==='arm64'?'Apple Silicon':arch}`:''}. Le modèle, son contexte et les autres applications partagent cette mémoire.</p>
    <div className="model-guide-uses">{uses.map(use=><button key={use.id} type="button" className={selected===use.id?'selected':''} aria-pressed={selected===use.id} onClick={()=>{setSelected(use.id);onSearch(use.query)}}>{use.label}</button>)}</div>
    <p>{selected===null?'Choisissez un usage pour voir des pistes adaptées.':uses.find(use=>use.id===selected)?.note}</p>
    {installed.map(m=><div key={m.path}><button type="button" className="model-guide-suggestion" onClick={()=>onSelect(m.path)}>Utiliser {m.name} · {(m.size/1e9).toFixed(1)} Go · {m.localService||m.source||'local'}{selected==='vision'&&m.vision!==true?' · projecteur détecté, compatibilité à vérifier':''} →</button></div>)}
    {suggestion&&!offline&&<div><button className="model-guide-suggestion" type="button" onClick={()=>onChoose(suggestion.repo)}>Voir {suggestion.label} sur Hugging Face →</button></div>}
    {offline&&<p>Les suggestions à télécharger seront disponibles avec une connexion.</p>}
    {selected!==null&&<p>Estimation indicative à partir du fichier et de la mémoire totale : la mémoire réellement disponible, le contexte et la vitesse ne sont pas mesurés. Vérifiez la vision, les outils et la licence dans la fiche du modèle.</p>}
  </section>;
}
