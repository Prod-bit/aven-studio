const {spawn}=require('node:child_process');
const {StringDecoder}=require('node:string_decoder');
function runCommand({command,cwd,signal,onOutput=()=>{},timeoutMs=600000}) {
  return new Promise((resolve,reject)=>{
    if(signal?.aborted)return resolve({exitCode:null,interrupted:true,output:'',warning:'Arrêt demandé avant le lancement.'});
    const windows=process.platform==='win32';
    const child=spawn(windows ? (process.env.ComSpec || 'cmd.exe') : '/bin/zsh',windows ? ['/d','/s','/c',command] : ['-lc',command],{cwd,detached:!windows,stdio:['ignore','pipe','pipe'],env:{...process.env,TERM:'dumb'}});
    let output='',dropped=0,reason='',settled=false,killTimer;
    const append=text=>{output+=text;if(output.length>1000000){dropped+=output.length-1000000;output=output.slice(-1000000)}onOutput(output,dropped)};
    const decoders=[new StringDecoder('utf8'),new StringDecoder('utf8')];
    child.stdout.on('data',chunk=>append(decoders[0].write(chunk)));child.stderr.on('data',chunk=>append(decoders[1].write(chunk)));
    const killGroup=signalName=>{if(!child.pid)return;try{if(windows) child.kill(signalName); else process.kill(-child.pid,signalName)}catch(e){if(e.code!=='ESRCH'){try{child.kill(signalName)}catch{}}}};
    const terminate=why=>{if(reason)return;reason=why;killGroup('SIGTERM');killTimer=setTimeout(()=>killGroup('SIGKILL'),1000);killTimer.unref?.()};
    const abort=()=>terminate('interrupted');signal?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(()=>terminate('timeout'),timeoutMs);timer.unref?.();
    function cleanup(){clearTimeout(timer);clearTimeout(killTimer);signal?.removeEventListener('abort',abort)}
    child.on('error',error=>{if(settled)return;settled=true;cleanup();reject(error)});
    child.on('close',(code,termSignal)=>{
      if(settled)return;settled=true;
      for(const decoder of decoders){const rest=decoder.end();if(rest)append(rest)}
      if(reason)killGroup('SIGKILL');
      cleanup();
      resolve({exitCode:Number.isInteger(code)?code:null,signal:termSignal||null,interrupted:reason==='interrupted',timedOut:reason==='timeout',output,...(dropped?{omittedCharacters:dropped}:{}),...(reason?{warning:'La commande a été interrompue ; vérifiez ses effets avant de la relancer.'}:{})});
    });
    if(signal?.aborted)abort();
  });
}
module.exports={runCommand};
