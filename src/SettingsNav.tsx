import { ArrowLeft, Settings2, Palette, Globe, KeyRound, Search, Library, Monitor, Clock3, ShieldCheck, Code2, Cpu, Puzzle } from 'lucide-react';

const groups = [
  { title: 'APPLICATION', items: [{ id:'general', title:'Général', icon:Settings2 }, { id:'appearance', title:'Apparence', icon:Palette }, { id:'browser', title:'Navigateur', icon:Globe }] },
  { title: 'MODÈLES', items: [{ id:'apikeys', title:'Clés API & Cloud', icon:KeyRound }, { id:'explorer', title:'Explorer', icon:Search }, { id:'models', title:'Bibliothèque et moteur', icon:Library }] },
  { title: 'ESPACE DE TRAVAIL', items: [{ id:'device', title:'Appareil', icon:Monitor }, { id:'sessions', title:'Sessions', icon:Clock3 }, { id:'permissions', title:'Permissions', icon:ShieldCheck }, { id:'runtime', title:'Moteur et mémoire', icon:Cpu }, { id:'developer', title:'Développeur', icon:Code2 }] },
  { title: 'EXTENSIONS', items: [{ id:'extensions', title:'MCP et plugins', icon:Puzzle }] },
];
export const settingsTitles: Record<string,string> = { general:'Général', appearance:'Apparence', browser:'Navigateur', apikeys:'Clés API & Cloud', models:'Bibliothèque et moteur', device:'Appareil', sessions:'Sessions', permissions:'Permissions', runtime:'Moteur et mémoire', developer:'Développeur', extensions:'MCP et plugins' };
export function SettingsNav({active,onBack,onSelect}:{active:string;onBack:()=>void;onSelect:(id:string)=>void}) {
  return <nav className="settings-nav" aria-label="Navigation des paramètres">
    <button className="back-settings" onClick={onBack}><ArrowLeft size={16}/> <span>Retour à Aven</span></button>
    <div className="settings-nav-title"><span className="settings-logo"><Settings2 size={18}/></span><div><h2>Paramètres</h2><p>Personnalisez votre espace</p></div></div>
    <div className="settings-nav-scroll">{groups.map(group=><div className="settings-nav-group" key={group.title}><div className="settings-group">{group.title}</div>{group.items.map(({id,title,icon:Icon})=><button key={id} type="button" className={'settings-nav-item '+(active===id?'active':'')} aria-current={active===id?'page':undefined} onClick={()=>onSelect(id)}><Icon size={16}/><span>{title}</span></button>)}</div>)}</div>
  </nav>;
}
