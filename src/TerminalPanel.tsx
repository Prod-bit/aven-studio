import {useEffect,useRef} from 'react';
import {Terminal} from '@xterm/xterm';
import {FitAddon} from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
export function TerminalPanel({projectId,sessionId}:{projectId:string;sessionId:string}){
 const host=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!projectId||!host.current)return;
  const term=new Terminal({cursorBlink:true,fontSize:13,fontFamily:'Menlo, monospace',theme:{background:'#202022',foreground:'#e8e6e2'},scrollback:5000});const fit=new FitAddon();term.loadAddon(fit);term.open(host.current);
  let ready=false,disposed=false;const pending:string[]=[];
  const off=window.aven.on('pty:data',(e:{id:string;data:string})=>{if(e.id===sessionId){if(ready)term.write(e.data);else pending.push(e.data)}});
  const resize=()=>{if(!ready||disposed)return;fit.fit();window.aven.ptyResize(sessionId,term.cols,term.rows).catch(()=>{})};
  window.aven.ptyOpen({projectId,sessionId}).then((s:{buffer:string})=>{if(disposed)return;term.write(s.buffer);ready=true;pending.forEach(d=>term.write(d));resize();term.focus()}).catch((e:Error)=>{if(!disposed)term.write('\r\n'+e.message)});
  const input=term.onData(d=>{if(ready)window.aven.ptyWrite(sessionId,d).catch((e:Error)=>term.write('\r\n'+e.message))});const observer=new ResizeObserver(resize);observer.observe(host.current);
  return()=>{disposed=true;off();input.dispose();observer.disconnect();term.dispose()};
 },[projectId,sessionId]);
 return projectId?<div className="interactive-terminal" ref={host}/>:<div className="blank">Sélectionnez un projet pour ouvrir un terminal.</div>;
}
