import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Globe, Layers, Loader2 } from 'lucide-react';
import { describeSubagentEvent, formatDuration, SubagentRecord } from './AgentActivity';

export function SubagentsPanel({ parentId, model, obscured }: { parentId: string; model: string; obscured: boolean }) {
  const [tasks, setTasks] = useState<SubagentRecord[]>([]);
  const [selected, setSelected] = useState('');
  const [objective, setObjective] = useState('');
  const [error, setError] = useState('');
  const [showBrowser, setShowBrowser] = useState(false);
  const [progress, setProgress] = useState<Record<string, { text?: string; phase?: string; effectiveModel?: string }>>({});
  const viewport = useRef<HTMLDivElement>(null);
  const lastBrowserAction = useRef('');
  const visible = tasks.filter(t => t.parentId === parentId);
  const task = visible.find(t => t.id === selected) || visible[0];
  const selectedTaskId = task?.id || '';

  useEffect(() => {
    window.aven.subagentsList().then(setTasks).catch((e: Error) => setError(e.message));
    return window.aven.on('subagents:update', (value: any) => {
      if (Array.isArray(value)) setTasks(value);
      else if (value.type === 'progress') setProgress(p => ({ ...p, [value.id]: {
        ...p[value.id],
        ...(value.phase ? { phase: value.phase, text: '' } : {}),
        ...(value.effectiveModel ? { effectiveModel: value.effectiveModel } : {}),
        ...(value.content || value.thinking ? { text: value.content || value.thinking } : {}),
      } }));
      else if (value.type === 'error') setError(value.message);
    });
  }, []);

  useEffect(() => {
    const update = () => {
      const r = viewport.current?.getBoundingClientRect();
      window.aven
        .subagentsLayout(selectedTaskId, showBrowser && !obscured && r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null)
        .catch((e: Error) => setError(e.message));
    };
    update();
    const observer = new ResizeObserver(update);
    if (viewport.current) observer.observe(viewport.current);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      window.aven.subagentsLayout(null, null).catch(() => {});
    };
  }, [selectedTaskId, showBrowser, obscured]);

  useEffect(() => {
    setSelected('');
    setShowBrowser(false);
    setObjective('');
    lastBrowserAction.current = '';
  }, [parentId]);

  useEffect(() => {
    const active = tasks.find(t => t.parentId === parentId && t.status === 'running' && t.pending?.name?.startsWith('browser_'));
    if (!active) return;
    const key = `${active.id}:${active.pending?.name}:${active.events.length}`;
    if (lastBrowserAction.current === key) return;
    lastBrowserAction.current = key;
    setSelected(active.id);
    setShowBrowser(true);
  }, [tasks, parentId]);

  const statusLabels: Record<string, string> = { queued: 'En attente', running: 'En cours', stopping: 'Arrêt en cours', paused: 'En pause', failed: 'Échec', interrupted: 'Interrompu', completed: 'Terminé' };

  return (
    <div className="subagents-panel">
      <form
        className="subagent-create"
        onSubmit={async e => {
          e.preventDefault();
          try {
            const id = await window.aven.subagentsSpawn({ parentId, model, objective });
            setSelected(id);
            setObjective('');
          } catch (e) {
            setError(String(e));
          }
        }}
      >
        <input
          aria-label="Objectif du sous-agent"
          value={objective}
          onChange={e => setObjective(e.target.value)}
          placeholder="Confier une sous-tâche…"
        />
        <button disabled={!objective.trim() || !parentId || !model}>Démarrer</button>
      </form>
      {error && <p className="subagent-error" role="alert">{error}</p>}
      <div className="subagent-list">
        {visible.map(t => {
          const running = ['running', 'queued', 'stopping'].includes(t.status);
          const count = t.events.filter(e => e.kind === 'action').length;
          return (
            <button
              className={'subagent-card ' + (task?.id === t.id ? 'selected' : '')}
              key={t.id}
              onClick={() => setSelected(t.id)}
            >
              <div className="subagent-card-top">
                {running ? <Loader2 size={13} className="spin-svg" /> : <Globe size={13} />}
                <strong>{t.objective}</strong>
              </div>
              <small>
                {statusLabels[t.status] || t.status} · {count} action{count !== 1 ? 's' : ''}
              </small>
            </button>
          );
        })}
        {!visible.length && (
          <div className="subagent-empty">
            <Layers size={15} />
            <span>Aucun sous-agent actif dans cette conversation.</span>
          </div>
        )}
      </div>
      {task && (
        <>
          <div className="subagent-toolbar">
            <button onClick={() => setShowBrowser(!showBrowser)}>
              {showBrowser ? 'Voir les étapes' : 'Voir le navigateur'}
            </button>
            {['running', 'queued'].includes(task.status) ? (
              <button onClick={() => window.aven.subagentsStop(task.id).catch((e: Error) => setError(e.message))}>Arrêter</button>
            ) : ['paused', 'failed', 'interrupted'].includes(task.status) ? (
              <button onClick={() => window.aven.subagentsResume(task.id).catch((e: Error) => setError(e.message))}>Reprendre</button>
            ) : null}
          </div>
          <div className="subagent-meta">
            <span>État : {statusLabels[task.status] || task.status}</span>
            <span title={progress[task.id]?.effectiveModel || task.model}>Modèle : {(progress[task.id]?.effectiveModel || task.model)?.split('/').pop()?.split('::').pop() || 'inconnu'}</span>
          </div>
          {showBrowser ? (
            <><div className="subagent-browser-status">{task.pending?.name?.startsWith('browser_') ? describeSubagentEvent({kind: 'action', name: task.pending.name}).label : 'Vue du navigateur du sous-agent'}</div><div className="subagent-viewport" ref={viewport} /></>
          ) : (
            <div className="subagent-events">
              {task.events.reduce<Array<{ action: any; result?: any }>>((acc, ev) => {
                if (ev.kind === 'result' && acc.length && !acc[acc.length - 1].result) {
                  acc[acc.length - 1].result = ev;
                } else if (ev.kind !== 'result') {
                  acc.push({ action: ev });
                }
                return acc;
              }, []).map((pair, i) => {
                const desc = describeSubagentEvent(pair.action);
                const dur = formatDuration(pair.result?.durationMs || pair.action.durationMs);
                return (
                  <details key={i} className="ag-sub-detail">
                    <summary className="ag-step-row">
                      <span className="ag-subagent-badge">{desc.icon}</span>
                      <span className="ag-step-verb">{pair.result?.content?.startsWith('Action interrompue')?'Interrompu · résultat inconnu · ':''}{desc.label}</span>
                      {dur && <span className="ag-step-dur">{dur}</span>}
                      {pair.result?.content && <ChevronRight size={12} className="ag-chevron" />}
                    </summary>
                    {pair.result?.content && <pre className="ag-step-detail">{pair.result.content}</pre>}
                  </details>
                );
              })}
              {['running', 'queued', 'stopping'].includes(task.status) && (
                <div className="ag-live-status-line">
                  <Loader2 size={13} className="spin-svg" />
                  <span className="ag-shimmer-text">{task.status === 'stopping' ? 'Arrêt en cours…' : task.status === 'queued' ? 'En attente d’un créneau…' : task.pending ? `Outil en cours : ${task.pending.name}` : progress[task.id]?.phase === 'waiting' ? 'En attente du moteur…' : progress[task.id]?.text || 'Exécution en cours…'}</span>
                </div>
              )}
              {(task.result || task.error) && (
                <div className="ag-think-body">{task.result || task.error}</div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
