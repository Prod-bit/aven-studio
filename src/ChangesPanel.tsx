import {useCallback, useEffect, useState} from 'react';
import {FilePlus2, FileText, RefreshCw} from 'lucide-react';

type Change = {path:string; status:string; previousPath?:string};
type Preview = {text:string; newFile?:boolean; review?:{id:string;created:boolean;preview:string}|null};
function statusLabel(status:string) {
  if (status === '??') return 'Nouveau';
  if (status.includes('R')) return 'Renommé';
  if (status.includes('D')) return 'Supprimé';
  if (status.includes('A')) return 'Ajouté';
  if (status.includes('U')) return 'Conflit';
  return 'Modifié';
}
export function ChangesPanel({projectId}:{projectId:string}) {
  const [files,setFiles]=useState<Change[]>([]), [selected,setSelected]=useState(''), [preview,setPreview]=useState<Preview|null>(null), [error,setError]=useState(''), [loading,setLoading]=useState(false), [version,setVersion]=useState(0);
  const [reviewBusy,setReviewBusy]=useState(false),[reviewError,setReviewError]=useState('');
  const refresh=useCallback(()=>setVersion(v=>v+1),[]);
  useEffect(()=>{
    let active=true;
    setFiles([]);setSelected('');setPreview(null);setError('');
    if (!projectId) return;
    setLoading(true);
    window.aven.projectChanges(projectId).then((list:Change[])=>{if(active){setFiles(list);setSelected(list[0]?.path||'')}}).catch((e:Error)=>{if(active)setError(e.message||String(e))}).finally(()=>{if(active)setLoading(false)});
    return ()=>{active=false};
  },[projectId,version]);
  useEffect(()=>{
    let active=true;setPreview(null);setReviewError('');
    if(!projectId||!selected)return;
    window.aven.projectFileDiff(projectId,selected).then((value:Preview)=>{if(active)setPreview(value)}).catch((e:Error)=>{if(active)setPreview({text:e.message||String(e)})});
    return ()=>{active=false};
  },[projectId,selected,version]);
  return <section className="changes-panel" aria-label="Modifications du projet">
    <header className="changes-heading"><div><strong>Modifications</strong><small>Fichiers suivis et nouveaux fichiers</small></div><button className="icon" type="button" title="Actualiser les modifications" aria-label="Actualiser les modifications" onClick={refresh}><RefreshCw size={15}/></button></header>
    {!projectId?<div className="changes-empty">Sélectionnez un projet pour examiner ses modifications.</div>:error?<div className="changes-empty" role="alert">Impossible de lire les modifications Git : {error}</div>:loading?<div className="changes-empty">Chargement des modifications…</div>:!files.length?<div className="changes-empty">Aucune modification dans ce projet.</div>:<>
      <div className="changes-list" aria-label="Fichiers modifiés">{files.map(file=><button type="button" key={file.path} className={'changes-file '+(selected===file.path?'selected':'')} onClick={()=>setSelected(file.path)} aria-pressed={selected===file.path}>{file.status==='??'?<FilePlus2 size={15}/>:<FileText size={15}/>}<span title={file.path}>{file.path}</span><small>{statusLabel(file.status)}</small></button>)}</div>
      <div className="changes-preview-title" title={selected}>{selected}</div>
      {preview?.review&&<div className="changes-review"><strong>Dernière modification d’Aven</strong><details><summary>Voir précisément cette modification</summary><pre>{preview.review.preview}</pre></details><p>Accepter conserve le fichier sans créer de commit. Refuser restaure son état juste avant cette modification.</p><div><button type="button" disabled={reviewBusy} onClick={async()=>{setReviewBusy(true);setReviewError('');try{await window.aven.projectReview(projectId,selected,preview.review!.id,'accept');refresh()}catch(e:any){setReviewError(e.message||String(e))}finally{setReviewBusy(false)}}}>Accepter</button><button type="button" disabled={reviewBusy} onClick={async()=>{setReviewBusy(true);setReviewError('');try{const result=await window.aven.projectReview(projectId,selected,preview.review!.id,'reject');if(!result.cancelled)refresh()}catch(e:any){setReviewError(e.message||String(e))}finally{setReviewBusy(false)}}}>Refuser</button></div>{reviewError&&<span role="alert">{reviewError}</span>}</div>}
      <pre className="changes-preview">{preview?preview.text.split('\n').map((line,i)=><span key={i} className={!preview.newFile&&line.startsWith('+')?'diff-add':!preview.newFile&&line.startsWith('-')?'diff-del':!preview.newFile&&line.startsWith('@@')?'diff-hunk':''}>{line+'\n'}</span>):'Chargement de l’aperçu…'}</pre>
    </>}
  </section>;
}
