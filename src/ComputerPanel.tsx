import {useEffect,useState} from 'react';
import {Monitor,ShieldCheck,Square} from 'lucide-react';
type Display={id:string;label:string;primary:boolean};
type Status={active:boolean;conversationId?:string;displayId?:string;lastAction?:string;pointer?:{x:number;y:number}|null};
export function ComputerPanel({conversationId}:{conversationId:string}) {
  const [displays,setDisplays]=useState<Display[]>([]),[display,setDisplay]=useState(''),[status,setStatus]=useState<Status>({active:false}),[frame,setFrame]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{
    let alive=true;
    window.aven.computerDisplays().then((items:Display[])=>{if(alive){setDisplays(items);setDisplay(items.find(x=>x.primary)?.id||items[0]?.id||'')}}).catch((e:Error)=>alive&&setError(e.message));
    window.aven.computerStatus().then((value:Status)=>alive&&setStatus(value));
    const off=window.aven.on('computer:state',(value:Status)=>setStatus(value));
    return ()=>{alive=false;off()};
  },[]);
  const active=status.active&&status.conversationId===conversationId;
  useEffect(()=>{
    if(!active){setFrame('');return}
    let alive=true,timer:ReturnType<typeof setTimeout>;
    const refresh=async()=>{try{const result=await window.aven.computerFrame(conversationId);if(alive){setFrame(result.dataUrl);setError('')}}catch(e:any){if(alive)setError(e.message||String(e))}finally{if(alive)timer=setTimeout(refresh,1000)}};
    refresh();return()=>{alive=false;clearTimeout(timer)};
  },[active,conversationId]);
  return <section className="computer-panel" aria-label="Contrôle de l’ordinateur">
    <header className="computer-heading"><Monitor size={17}/><div><strong>Ordinateur</strong><small>Vue de l’écran autorisé</small></div></header>
    {!active ? <div className="computer-setup"><ShieldCheck size={24}/><h3>Contrôle à la demande</h3><p>Autorisez un écran pour cette conversation. L’agent pourra le voir et demander des clics ou des saisies. Les captures peuvent être envoyées au modèle choisi.</p>
      {status.active&&<p>Une autre conversation utilise déjà le contrôle. Une nouvelle autorisation remplacera cette session.</p>}
      <label>Écran<select value={display} onChange={e=>setDisplay(e.target.value)}>{displays.map(d=><option key={d.id} value={d.id}>{d.label}{d.primary?' · principal':''}</option>)}</select></label>
      <button type="button" className="primary" disabled={!display||!conversationId||busy} onClick={async()=>{setBusy(true);setError('');try{setStatus(await window.aven.computerStart(conversationId,display))}catch(e:any){setError(e.message||String(e))}finally{setBusy(false)}}}>{busy?'Préparation…':'Autoriser cet écran'}</button>
      <button type="button" className="text-button" onClick={()=>window.aven.computerAccessibility().catch((e:Error)=>setError(e.message))}>Configurer l’accessibilité macOS</button>
    </div>:<><div className="computer-active"><span><span className="computer-dot"/> Contrôle actif · {status.lastAction||'En attente'}</span><button type="button" onClick={()=>window.aven.computerStop()}><Square size={12}/> Arrêter</button></div><div className="computer-view">{frame?<div className="computer-frame"><img src={frame} alt="Écran partagé avec l’agent"/>{status.pointer&&<span className="computer-pointer" style={{left:`${status.pointer.x*100}%`,top:`${status.pointer.y*100}%`}}/>}</div>:<p>Chargement de l’écran…</p>}</div><p className="computer-note">Les clics et saisies demandent votre accord. Arrêtez la session pour reprendre immédiatement le contrôle.</p></>}
    {error&&<div className="computer-error" role="alert">{error}</div>}
  </section>;
}
