import React, { useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  Database,
  Gauge,
  HardDrive,
  Layers,
  Loader2,
  Minimize2,
  Play,
  Power,
  RefreshCw,
  Square,
  Terminal,
  Zap,
} from 'lucide-react';

type TelemetryData = {
  at: number;
  cpu: { percent: number; cores: number; model: string; avenPercent: number; enginePercent: number };
  memory: {
    totalBytes: number;
    usedBytes: number;
    freeBytes: number;
    compressedBytes: number;
    avenBytes: number;
    engineBytes: number;
  };
  engine: {
    loaded: boolean;
    pid: number | null;
    modelPath: string | null;
    modelName: string | null;
    contextLimit: number;
    busy: boolean;
  };
  storage: {
    diskTotalBytes: number;
    diskFreeBytes: number;
    avenModelsBytes: number;
    externalModelsBytes: number;
    userDataBytes: number;
    modelsCount: number;
  };
  tasks: {
    conversationsTotal: number;
    activeRuns: Array<{
      id: string;
      title: string;
      status: string;
      steps: number;
      mode: string;
      promptTokens: number;
      contextLimit: number;
      tokensPerSecond: number | null;
      compactedCount: number;
    }>;
    recentMetrics: Array<{ id: string; title: string; tps: number; durationMs: number }>;
    subagents: Array<{ id: string; parentId: string; objective: string; status: string; actions: number }>;
    terminals: Array<{
      projectId: string;
      projectName: string;
      pid: number;
      startedAt: number;
      bufferBytes: number;
      ramBytes: number;
      cpuPercent: number;
    }>;
  };
};

function fmtBytes(n: number): string {
  if (!n || n <= 0) return '0 Mo';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} Go`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(0)} Mo`;
  return `${Math.round(n / 1e3)} Ko`;
}

function Sparkline({ values, max = 100, color = 'currentColor' }: { values: number[]; max?: number; color?: string }) {
  const pts = values.length >= 2 ? values : [0, ...(values.length ? values : [0])];
  const w = 140;
  const h = 34;
  const safeMax = Math.max(max, ...pts, 1);
  const coords = pts.map((v, i) => {
    const x = (i / (pts.length - 1)) * w;
    const y = h - Math.max(2, Math.min(h - 2, (v / safeMax) * (h - 6) + 2));
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const area = `0,${h} ${coords.join(' ')} ${w},${h}`;
  return (
    <svg className="mon-sparkline" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <polygon points={area} fill={color} opacity="0.12" />
      <polyline points={coords.join(' ')} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MonitorPanel({
  onSelectConversation,
  onOpenTerminal,
  onCompactConversation,
}: {
  onSelectConversation: (id: string) => void;
  onOpenTerminal: () => void;
  onCompactConversation: (id: string) => void;
}) {
  const [snap, setSnap] = useState<TelemetryData | null>(null);
  const [cpuHist, setCpuHist] = useState<number[]>([0]);
  const [ramHist, setRamHist] = useState<number[]>([0]);
  const [unloading, setUnloading] = useState(false);
  const [notice, setNotice] = useState('');

  const refresh = async () => {
    try {
      const d: TelemetryData = await window.aven.telemetrySnapshot();
      setSnap(d);
      setCpuHist(h => [...h.slice(-29), Math.min(100, d.cpu.percent + d.cpu.enginePercent * 0.25)]);
      const ramPct = d.memory.totalBytes ? (d.memory.usedBytes / d.memory.totalBytes) * 100 : 0;
      setRamHist(h => [...h.slice(-29), Math.round(ramPct * 10) / 10]);
    } catch {}
  };

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 1600);
    return () => clearInterval(timer);
  }, []);

  if (!snap) {
    return (
      <div className="mon-loading">
        <Loader2 size={16} className="spin-svg" />
        <span>Initialisation de la télémétrie locale…</span>
      </div>
    );
  }

  const ramTotal = snap.memory.totalBytes || 1;
  const ramPct = Math.min(100, Math.round((snap.memory.usedBytes / ramTotal) * 100));
  const engineRamPct = Math.min(100, (snap.memory.engineBytes / ramTotal) * 100);
  const avenRamPct = Math.min(100, (snap.memory.avenBytes / ramTotal) * 100);
  const otherRamPct = Math.max(0, ramPct - engineRamPct - avenRamPct);

  const diskTotal = snap.storage.diskTotalBytes || 1;
  const diskUsed = Math.max(0, diskTotal - snap.storage.diskFreeBytes);
  const diskPct = Math.min(100, Math.round((diskUsed / diskTotal) * 100));

  const latestTps =
    snap.tasks.activeRuns.find(r => r.tokensPerSecond)?.tokensPerSecond ??
    snap.tasks.recentMetrics[0]?.tps ??
    null;

  const runningSubs = snap.tasks.subagents.filter(s => ['running', 'queued'].includes(s.status));

  return (
    <div className="mon-panel">
      <div className="mon-header">
        <div className="mon-header-left">
          <span className={'mon-live-dot ' + (snap.engine.busy || runningSubs.length ? 'busy' : 'idle')} />
          <div>
            <h2>Ressources & Activité IA</h2>
            <p>
              {snap.cpu.model} · {snap.cpu.cores} cœurs · Temps réel
            </p>
          </div>
        </div>
        <button type="button" className="icon mon-refresh-btn" title="Actualiser maintenant" onClick={refresh}>
          <RefreshCw size={14} />
        </button>
      </div>

      {notice && (
        <div className="mon-notice" onClick={() => setNotice('')}>
          {notice}
        </div>
      )}

      {/* Top 2x2 Widget Grid */}
      <div className="mon-grid">
        {/* RAM Widget */}
        <div className="mon-card">
          <div className="mon-card-top">
            <span className="mon-card-label">
              <Database size={13} /> Mémoire unifiée (RAM)
            </span>
            <strong className={'mon-badge ' + (ramPct > 88 ? 'warn' : '')}>{ramPct} %</strong>
          </div>
          <div className="mon-hero-row">
            <div>
              <div className="mon-big-value">{fmtBytes(snap.memory.usedBytes)}</div>
              <div className="mon-sub-value">sur {fmtBytes(snap.memory.totalBytes)} · {fmtBytes(snap.memory.freeBytes)} libre</div>
            </div>
            <Sparkline values={ramHist} max={100} color="#60a5fa" />
          </div>
          <div className="mon-stacked-bar" title="Répartition RAM">
            <span style={{ width: `${engineRamPct}%` }} className="seg-engine" />
            <span style={{ width: `${avenRamPct}%` }} className="seg-aven" />
            <span style={{ width: `${otherRamPct}%` }} className="seg-sys" />
          </div>
          <div className="mon-legend">
            <span><i className="dot-engine" /> Modèle IA : {fmtBytes(snap.memory.engineBytes)}</span>
            <span><i className="dot-aven" /> Aven : {fmtBytes(snap.memory.avenBytes)}</span>
          </div>
        </div>

        {/* CPU / Compute Power Widget */}
        <div className="mon-card">
          <div className="mon-card-top">
            <span className="mon-card-label">
              <Cpu size={13} /> Calcul & Inférence
            </span>
            <strong className="mon-badge">{snap.cpu.percent.toFixed(1)} %</strong>
          </div>
          <div className="mon-hero-row">
            <div>
              <div className="mon-big-value">
                {latestTps ? `${latestTps.toFixed(1)} tok/s` : `${snap.cpu.percent.toFixed(0)} % CPU`}
              </div>
              <div className="mon-sub-value">
                Moteur IA : {snap.cpu.enginePercent.toFixed(1)} % · UI : {snap.cpu.avenPercent.toFixed(1)} %
              </div>
            </div>
            <Sparkline values={cpuHist} max={100} color="#34d399" />
          </div>
          <div className="mon-stacked-bar">
            <span style={{ width: `${Math.min(100, snap.cpu.percent)}%` }} className="seg-compute" />
          </div>
          <div className="mon-legend">
            <span><Zap size={11} /> Fenêtre : {snap.engine.contextLimit.toLocaleString('fr-FR')} tok</span>
            <span>{snap.engine.busy ? 'Inférence active' : 'Au repos'}</span>
          </div>
        </div>

        {/* Local Model Engine Widget */}
        <div className="mon-card">
          <div className="mon-card-top">
            <span className="mon-card-label">
              <Gauge size={13} /> Moteur IA intégré
            </span>
            <span className={'mon-state-pill ' + (snap.engine.loaded ? 'on' : 'off')}>
              {snap.engine.loaded ? (snap.engine.busy ? 'En cours' : 'Chargé') : 'Veille'}
            </span>
          </div>
          <div className="mon-model-box">
            <strong className="mon-model-name">
              {snap.engine.modelName || 'Aucun modèle en RAM'}
            </strong>
            <span className="mon-sub-value">
              {snap.engine.loaded
                ? `PID ${snap.engine.pid} · ${fmtBytes(snap.memory.engineBytes)} alloués`
                : 'Le moteur démarre automatiquement à la première requête.'}
            </span>
          </div>
          {snap.engine.loaded && (
            <button
              type="button"
              className="mon-action-btn"
              disabled={unloading || snap.engine.busy}
              onClick={async () => {
                setUnloading(true);
                try {
                  await window.aven.unloadModel();
                  await refresh();
                } catch (e: any) {
                  setNotice(e.message || String(e));
                } finally {
                  setUnloading(false);
                }
              }}
            >
              <Power size={12} /> Libérer la mémoire vive
            </button>
          )}
        </div>

        {/* Storage Widget */}
        <div className="mon-card">
          <div className="mon-card-top">
            <span className="mon-card-label">
              <HardDrive size={13} /> Stockage & Modèles ({snap.storage.modelsCount})
            </span>
            <strong className="mon-badge">{fmtBytes(snap.storage.diskFreeBytes)} libres</strong>
          </div>
          <div className="mon-storage-rows">
            <div className="mon-kv">
              <span>Bibliothèque Aven (GGUF)</span>
              <strong>{fmtBytes(snap.storage.avenModelsBytes)}</strong>
            </div>
            <div className="mon-kv">
              <span>Modèles externes (LM Studio / HF)</span>
              <strong>{fmtBytes(snap.storage.externalModelsBytes)}</strong>
            </div>
            <div className="mon-kv">
              <span>Sessions, journaux & cache</span>
              <strong>{fmtBytes(snap.storage.userDataBytes)}</strong>
            </div>
          </div>
          <div className="mon-stacked-bar">
            <span style={{ width: `${diskPct}%` }} className="seg-sys" />
          </div>
        </div>
      </div>

      {/* Active Agents & Tasks Section */}
      <div className="mon-section">
        <div className="mon-section-head">
          <span><Activity size={13} /> Agents & Fenêtres contextuelles</span>
          <small>{snap.tasks.activeRuns.length} actif(s) · {snap.tasks.conversationsTotal} conversations</small>
        </div>
        {snap.tasks.activeRuns.length === 0 ? (
          <div className="mon-empty-row">Aucune tâche principale en cours d’exécution.</div>
        ) : (
          <div className="mon-rows">
            {snap.tasks.activeRuns.map(run => {
              const pct = Math.min(100, Math.round((run.promptTokens / Math.max(1, run.contextLimit)) * 100));
              return (
                <div key={run.id} className="mon-task-row">
                  <button type="button" className="mon-task-main" onClick={() => onSelectConversation(run.id)}>
                    <div className="mon-task-title">
                      {run.status === 'running' ? <Loader2 size={13} className="spin-svg" /> : <Activity size={13} />}
                      <strong>{run.title}</strong>
                      {run.mode && <span className="mon-mini-tag">/{run.mode}</span>}
                    </div>
                    <div className="mon-task-meta">
                      <span>{run.steps} étapes</span>
                      <span>· Contexte {pct} % ({run.promptTokens.toLocaleString('fr-FR')} / {run.contextLimit.toLocaleString('fr-FR')})</span>
                      {run.compactedCount > 0 && <span>· Compacté {run.compactedCount}×</span>}
                    </div>
                  </button>
                  <button
                    type="button"
                    className="mon-mini-btn"
                    title="Compacter le contexte sans interrompre"
                    onClick={() => onCompactConversation(run.id)}
                  >
                    <Minimize2 size={12} /> Compacter
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Subagents Section */}
      <div className="mon-section">
        <div className="mon-section-head">
          <span><Layers size={13} /> Sous-agents autonomes</span>
          <small>{runningSubs.length} en cours · {snap.tasks.subagents.length} total</small>
        </div>
        {snap.tasks.subagents.length === 0 ? (
          <div className="mon-empty-row">Aucun sous-agent lancé dans les sessions actuelles.</div>
        ) : (
          <div className="mon-rows">
            {snap.tasks.subagents.slice(-8).reverse().map(sub => {
              const active = ['running', 'queued'].includes(sub.status);
              return (
                <div key={sub.id} className="mon-task-row">
                  <div className="mon-task-main static">
                    <div className="mon-task-title">
                      {active ? <Loader2 size={13} className="spin-svg" /> : <Layers size={13} />}
                      <strong>{sub.objective}</strong>
                    </div>
                    <div className="mon-task-meta">
                      <span>Statut : {sub.status}</span>
                      <span>· {sub.actions} action(s)</span>
                    </div>
                  </div>
                  {active ? (
                    <button
                      type="button"
                      className="mon-mini-btn"
                      onClick={() => window.aven.subagentsStop(sub.id).then(refresh).catch(() => {})}
                    >
                      <Square size={11} /> Pause
                    </button>
                  ) : ['paused', 'interrupted', 'failed'].includes(sub.status) ? (
                    <button
                      type="button"
                      className="mon-mini-btn"
                      onClick={() => window.aven.subagentsResume(sub.id).then(refresh).catch(() => {})}
                    >
                      <Play size={11} /> Reprendre
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* PTY Terminals Section */}
      <div className="mon-section">
        <div className="mon-section-head">
          <span><Terminal size={13} /> Terminaux & Processus Shell</span>
          <small>{snap.tasks.terminals.length} session(s) PTY</small>
        </div>
        {snap.tasks.terminals.length === 0 ? (
          <div className="mon-empty-row">Aucun terminal interactif ouvert.</div>
        ) : (
          <div className="mon-rows">
            {snap.tasks.terminals.map(term => (
              <div key={term.projectId} className="mon-task-row">
                <button type="button" className="mon-task-main" onClick={onOpenTerminal}>
                  <div className="mon-task-title">
                    <Terminal size={13} />
                    <strong>{term.projectName}</strong>
                    <span className="mon-mini-tag">PID {term.pid}</span>
                  </div>
                  <div className="mon-task-meta">
                    <span>RAM : {fmtBytes(term.ramBytes)}</span>
                    <span>· CPU : {term.cpuPercent.toFixed(1)} %</span>
                    <span>· Tampon : {fmtBytes(term.bufferBytes)}</span>
                  </div>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
