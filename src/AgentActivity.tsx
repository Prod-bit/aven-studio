import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock,
  Compass,
  Copy,
  Download,
  FileText,
  FolderOpen,
  Globe,
  Layers,
  Loader2,
  Minimize2,
  Search,
  Sparkles,
  Terminal,
} from 'lucide-react';

export type StepPlanItem = { title: string; status: 'pending' | 'in_progress' | 'done' };

export type EnrichedMsg = {
  id: string;
  role: string;
  content: string;
  images?: string[];
  at?: number;
  durationMs?: number;
  toolName?: string;
  lineCount?: number;
  subagentId?: string;
  interrupted?: boolean;
  originalLength?: number;
  liveOutput?: string;
  liveOmitted?: number;
};

export type SubagentRecord = {
  id: string;
  parentId: string;
  objective: string;
  model?: string;
  pending?: { name: string } | null;
  status: string;
  result?: string;
  error?: string;
  createdAt?: number;
  finishedAt?: number;
  events: Array<{ kind: string; name?: string; args?: string; content?: string; durationMs?: number; at: number }>;
};

export function splitThinkingText(raw: string): { thinking: string; content: string; openThink: boolean } {
  if (!raw || !raw.includes('<think>')) return { thinking: '', content: raw || '', openThink: false };
  let thinking = '';
  let content = '';
  let i = 0;
  while (i < raw.length) {
    const start = raw.indexOf('<think>', i);
    if (start < 0) {
      content += raw.slice(i);
      break;
    }
    content += raw.slice(i, start);
    const end = raw.indexOf('</think>', start + 7);
    if (end < 0) {
      thinking += (thinking ? '\n' : '') + raw.slice(start + 7);
      return { thinking: thinking.trim(), content: content.trim(), openThink: true };
    }
    thinking += (thinking ? '\n' : '') + raw.slice(start + 7, end);
    i = end + 8;
  }
  return { thinking: thinking.trim(), content: content.trim(), openThink: false };
}

export function formatDuration(ms?: number): string {
  if (!ms || ms < 500) return '';
  const totalSec = Math.max(1, Math.round(ms / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

function fileBadgeMeta(filePath: string): { badge: string; cls: string; base: string } {
  const clean = (filePath || '').replace(/\/+$/, '');
  const base = clean.split('/').pop() || clean || 'fichier';
  const ext = (base.includes('.') ? base.split('.').pop() || '' : '').toLowerCase();
  if (ext === 'tsx' || ext === 'jsx') return { badge: '⚛', cls: 'ext-react', base };
  if (ext === 'ts') return { badge: 'TS', cls: 'ext-ts', base };
  if (ext === 'js' || ext === 'cjs' || ext === 'mjs') return { badge: 'JS', cls: 'ext-js', base };
  if (ext === 'css' || ext === 'scss') return { badge: '{}', cls: 'ext-css', base };
  if (ext === 'json') return { badge: '{}', cls: 'ext-json', base };
  if (ext === 'md') return { badge: 'M↓', cls: 'ext-md', base };
  if (ext === 'py') return { badge: 'PY', cls: 'ext-py', base };
  if (ext === 'sh') return { badge: '$_', cls: 'ext-sh', base };
  return { badge: '📄', cls: 'ext-generic', base };
}

export function FileChip({ path, suffix }: { path: string; suffix?: string }) {
  const meta = fileBadgeMeta(path);
  return (
    <span className="ag-file-chip" title={path}>
      <span className={'ag-file-ext ' + meta.cls}>{meta.badge}</span>
      <span className="ag-file-name">{meta.base}</span>
      {suffix && <span className="ag-file-suffix">{suffix}</span>}
    </span>
  );
}

function nodeText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join('');
  if (React.isValidElement<{children?: React.ReactNode}>(node)) return nodeText(node.props.children);
  return '';
}

function CopyControl({ label, getText }: { label: string; getText: () => string }) {
  const [state, setState] = useState<'idle'|'copied'|'error'>('idle');
  return <button type="button" className="ag-copy-control" aria-label={label} onClick={async()=>{
    try { if (!navigator.clipboard) throw Error('Presse-papiers indisponible'); await navigator.clipboard.writeText(getText()); setState('copied'); }
    catch { setState('error'); }
    window.setTimeout(()=>setState('idle'),2000);
  }}>{state==='copied'?<Check size={13}/>:<Copy size={13}/>} {state==='copied'?'Copié':state==='error'?'Copie impossible':'Copier'}</button>;
}

function CodeBlock({ children }: { children?: React.ReactNode }) {
  return <div className="ag-code-wrap"><CopyControl label="Copier le code" getText={()=>nodeText(children).replace(/\n$/, '')}/><pre className="ag-code-block">{children}</pre></div>;
}

function TableBlock({ children }: { children?: React.ReactNode }) {
  const ref = React.useRef<HTMLTableElement>(null);
  return <div className="ag-table-wrap"><div className="ag-table-actions"><CopyControl label="Copier le tableau" getText={()=>Array.from(ref.current?.querySelectorAll('tr') || []).map(row=>Array.from(row.querySelectorAll('th,td')).map(cell=>(cell.textContent || '').replace(/\s+/g,' ').trim()).join('\t')).join('\n')}/></div><div className="ag-table-scroll"><table ref={ref}>{children}</table></div></div>;
}

export function FormattedAnswer({ content, streaming }: { content: string; streaming?: boolean }) {
  return (
    <div className="ag-prose">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} skipHtml components={{
        a: ({href, children}) => <a href={href} onClick={e => { e.preventDefault(); if (href && /^https?:\/\//i.test(href)) window.dispatchEvent(new CustomEvent('aven:open-link', {detail: href})); }}>{children}</a>,
        img: ({alt}) => <span>{alt || '[image]'}</span>,
        pre: ({children}) => <CodeBlock>{children}</CodeBlock>,
        table: ({children}) => <TableBlock>{children}</TableBlock>,
      }}>{content}</ReactMarkdown>
      {streaming && <span className="stream-caret" />}
    </div>
  );
}

type StepItem =
  | { kind: 'thinking'; id: string; text: string; durationMs?: number }
  | {
      kind: 'tool';
      id: string;
      name: string;
      args: any;
      rawAction: string;
      observation?: string;
      originalLength?: number;
      liveOutput?: string;
      liveOmitted?: number;
      interrupted?: boolean;
      durationMs?: number;
      lineCount?: number;
      diffStats?: { path: string; added: number; removed: number };
    };

export type TimelineEntry =
  | { type: 'user'; msg: EnrichedMsg }
  | { type: 'assistant'; id: string; content: string; interrupted?: boolean }
  | { type: 'notice'; id: string; content: string }
  | { type: 'subagent'; id: string; objective: string; subagentId?: string; rawAction: string; observation?: string }
  | { type: 'activity-group'; id: string; steps: StepItem[]; totalMs: number; edits: Array<{ path: string; added: number; removed: number }> };

function parseActionContent(raw: string): { name: string; args: any } {
  const firstSpace = raw.indexOf(' ');
  const name = firstSpace > 0 ? raw.slice(0, firstSpace) : raw;
  let args: any = {};
  if (firstSpace > 0) {
    try {
      args = JSON.parse(raw.slice(firstSpace + 1));
    } catch {}
  }
  return { name, args };
}

function parseDiffFromObservation(obs?: string, fallbackPath?: string): { path: string; added: number; removed: number } | undefined {
  if (!obs) return undefined;
  const m = obs.match(/^Fichier écrit\s*:\s*(.+?)(?:\s*\(\+(\d+)\s+-(\d+)\))?\.?$/m);
  if (!m) return undefined;
  return {
    path: (m[1] || fallbackPath || 'fichier').trim(),
    added: m[2] ? Number(m[2]) : 0,
    removed: m[3] ? Number(m[3]) : 0,
  };
}

export function buildTimeline(messages: EnrichedMsg[]): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  let pendingSteps: StepItem[] = [];
  let groupStartAt = 0;
  let groupEndAt = 0;

  const flushGroup = (suffixId: string) => {
    if (!pendingSteps.length) return;
    const summedMs = pendingSteps.reduce((acc, s) => acc + (s.durationMs || 0), 0);
    const spanMs = groupStartAt && groupEndAt && groupEndAt >= groupStartAt ? groupEndAt - groupStartAt : 0;
    const totalMs = Math.max(summedMs, spanMs);
    const editsMap = new Map<string, { path: string; added: number; removed: number }>();
    for (const s of pendingSteps) {
      if (s.kind === 'tool' && s.diffStats) {
        const prev = editsMap.get(s.diffStats.path) || { path: s.diffStats.path, added: 0, removed: 0 };
        prev.added += s.diffStats.added;
        prev.removed += s.diffStats.removed;
        editsMap.set(s.diffStats.path, prev);
      }
    }
    entries.push({
      type: 'activity-group',
      id: `grp-${suffixId}`,
      steps: pendingSteps,
      totalMs,
      edits: [...editsMap.values()],
    });
    pendingSteps = [];
    groupStartAt = 0;
    groupEndAt = 0;
  };

  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.role === 'user') {
      flushGroup(m.id);
      entries.push({ type: 'user', msg: m });
      continue;
    }
    if (m.role === 'thinking') {
      if (!groupStartAt && m.at) groupStartAt = m.at;
      if (m.at) groupEndAt = m.at;
      pendingSteps.push({ kind: 'thinking', id: m.id, text: m.content, durationMs: m.durationMs });
      continue;
    }
    if (m.role === 'action') {
      if (/^(Exécution mise en pause|Reprise de la tâche|Reprise automatique après redémarrage)/.test(m.content)) {
        flushGroup(m.id);
        entries.push({ type: 'notice', id: m.id, content: m.content });
        continue;
      }
      const { name, args } = parseActionContent(m.content);
      const next = messages[i + 1]?.role === 'observation' ? messages[i + 1] : undefined;
      if (next) i++;
      if (!groupStartAt && m.at) groupStartAt = m.at;
      if (next?.at || m.at) groupEndAt = (next?.at || m.at)!;
      if (name === 'agent_status') continue; // Internal polling stays silent unless expanded inside subagent
      if (name === 'agent_delegate') {
        flushGroup(m.id);
        let subId = m.subagentId;
        if (!subId && next?.content) {
          try {
            subId = JSON.parse(next.content).id;
          } catch {}
        }
        entries.push({
          type: 'subagent',
          id: m.id,
          objective: String(args.objective || 'Sous-agent'),
          subagentId: subId,
          rawAction: m.content,
          observation: next?.content,
        });
        continue;
      }
      const diffStats =
        name === 'project_write' || name === 'project_edit'
          ? parseDiffFromObservation(next?.content, args.path)
          : name === 'project_download_image' && args.path && next?.content && !next.content.startsWith('Erreur')
          ? { path: String(args.path), added: 1, removed: 0 }
          : undefined;
      const lineCount = m.lineCount || (name === 'project_read' && next?.content && !next.content.startsWith('Erreur') ? next.content.split('\n').length : undefined);
      pendingSteps.push({
        kind: 'tool',
        id: m.id,
        name,
        args,
        rawAction: m.content,
        observation: next?.content,
        originalLength: next?.originalLength,
        liveOutput: m.liveOutput,
        liveOmitted: m.liveOmitted,
        interrupted: next?.interrupted,
        durationMs: m.durationMs || next?.durationMs,
        lineCount,
        diffStats,
      });
      continue;
    }
    if (m.role === 'observation') {
      continue;
    }
    // Assistant message: also strip any legacy <think>...</think> blocks cleanly
    const split = splitThinkingText(m.content);
    if (split.thinking) {
      pendingSteps.push({ kind: 'thinking', id: `${m.id}-think`, text: split.thinking, durationMs: m.durationMs });
    }
    flushGroup(m.id);
    if (split.content) {
      entries.push({ type: 'assistant', id: m.id, content: split.content, interrupted: m.interrupted });
    }
  }
  flushGroup('tail');
  return entries;
}

export function describeSubagentEvent(ev: { kind: string; name?: string; args?: string; content?: string; durationMs?: number }): { icon: React.ReactNode; label: string } {
  if (ev.kind === 'thinking') {
    const d = formatDuration(ev.durationMs);
    return { icon: <Sparkles size={12} />, label: `Réflexion${d ? ` pendant ${d}` : ''}` };
  }
  let args: any = {};
  if (ev.args) {
    try {
      args = JSON.parse(ev.args);
    } catch {}
  }
  switch (ev.name) {
    case 'browser_navigate':
      return { icon: <Globe size={12} />, label: `Navigation vers ${args.url || 'page web'}` };
    case 'browser_search':
      return { icon: <Search size={12} />, label: `Recherche web · ${args.query || ''}` };
    case 'browser_inspect':
      return { icon: <Compass size={12} />, label: 'Inspection du contenu de la page' };
    case 'browser_click':
      return { icon: <Globe size={12} />, label: `Clic sur l’élément #${args.index ?? ''}` };
    case 'browser_type':
      return { icon: <Globe size={12} />, label: `Saisie « ${String(args.text || '').slice(0, 40)} »` };
    case 'project_read':
      return { icon: <FileText size={12} />, label: `Lecture de ${args.path || 'fichier'}` };
    case 'project_write':
      return { icon: <FileText size={12} />, label: `Écriture de ${args.path || 'fichier'}` };
    case 'project_run_command':
      return { icon: <Terminal size={12} />, label: `Commande · ${String(args.command || '').slice(0, 50)}` };
    default:
      return { icon: <Globe size={12} />, label: ev.name || 'Action' };
  }
}

function SingleStepView({ step }: { step: StepItem }) {
  const [manualOpen, setManualOpen] = useState<boolean|null>(null);
  const open = manualOpen ?? (step.kind === 'tool' && !!step.liveOutput);
  const [detailLimit, setDetailLimit] = useState(4000);

  if (step.kind === 'thinking') {
    const dur = formatDuration(step.durationMs);
    return (
      <div className="ag-step-item">
        <button type="button" className="ag-step-row" onClick={() => setManualOpen(!open)} aria-expanded={open}>
          <span className="ag-step-verb">Réflexion{dur ? ` pendant ${dur}` : ''}</span>
          <ChevronRight size={12} className={'ag-chevron ' + (open ? 'open' : '')} />
        </button>
        {open && <div className="ag-think-body">{step.text}</div>}
      </div>
    );
  }

  const { name, args, observation, durationMs, lineCount, diffStats } = step;
  let commandResult: {output?:string;interrupted?:boolean;timedOut?:boolean;exitCode?:number|null;warning?:string;omittedCharacters?:number}|null=null;
  if(name==='project_run_command'&&observation){try{commandResult=JSON.parse(observation)}catch{}}
  const dur = formatDuration(durationMs);
  const hasDetail = Boolean(observation || step.rawAction);

  let headerContent: React.ReactNode;
  switch (name) {
    case 'project_read':
      headerContent = (
        <>
          <span className="ag-step-verb">{step.interrupted ? 'Lecture interrompue' : observation?.startsWith('Erreur') ? 'Lecture impossible' : observation ? 'Analysé' : 'Lecture en cours ou résultat inconnu'}</span>
          <FileChip path={String(args.path || 'fichier')} suffix={lineCount ? `#L1-${lineCount}` : undefined} />
        </>
      );
      break;
    case 'computer_inspect':
    case 'computer_screenshot':
    case 'computer_click':
    case 'computer_scroll':
    case 'computer_type':
    case 'computer_key':
      headerContent = <><Globe size={13} className="ag-row-icon" /><span className="ag-step-verb">{{computer_inspect:'Inspection de l’ordinateur',computer_screenshot:'Capture de l’écran',computer_click:'Clic sur l’écran',computer_scroll:'Défilement de l’écran',computer_type:'Saisie sur l’ordinateur',computer_key:'Touche du clavier'}[name]}{step.interrupted?' · résultat inconnu':observation?.startsWith('Erreur')?' · refusé ou impossible':observation?' · terminé':' · en cours ou résultat inconnu'}</span></>;
      break;
    case 'project_write':
    case 'project_edit':
      headerContent = (
        <>
          <span className="ag-step-verb">{diffStats ? 'Modifié' : observation?.startsWith('Erreur') ? 'Modification impossible' : 'Modification en cours ou résultat inconnu'}</span>
          <FileChip path={String(args.path || diffStats?.path || 'fichier')} />
          {diffStats && (diffStats.added > 0 || diffStats.removed > 0) && (
            <span className="ag-diff-counts">
              <span className="diff-plus">+{diffStats.added}</span>
              <span className="diff-minus">-{diffStats.removed}</span>
            </span>
          )}
        </>
      );
      break;
    case 'project_grep':
      headerContent = (
        <>
          <Search size={13} className="ag-row-icon" />
          <span className="ag-step-verb">Recherché dans le code · {String(args.query || '')}</span>
        </>
      );
      break;
    case 'browser_scroll':
      headerContent = (
        <>
          <Globe size={13} className="ag-row-icon" />
          <span className="ag-step-verb">Défilement page ({String(args.direction || 'down')})</span>
        </>
      );
      break;
    case 'agent_delegate_batch':
      headerContent = (
        <>
          <Layers size={13} className="ag-row-icon" />
          <span className="ag-step-verb">
            Lancé {Array.isArray(args.objectives) ? args.objectives.length : 'plusieurs'} sous-agents en parallèle
          </span>
        </>
      );
      break;
    case 'agent_wait_all':
      headerContent = (
        <>
          <Layers size={13} className="ag-row-icon" />
          <span className="ag-step-verb">Collecte des résultats des sous-agents</span>
        </>
      );
      break;
    case 'project_download_image':
      headerContent = (
        <>
          <Download size={13} className="ag-row-icon" />
          <span className="ag-step-verb">Image enregistrée</span>
          <FileChip path={String(args.path || 'image')} />
        </>
      );
      break;
    case 'project_list':
      headerContent = (
        <>
          <FolderOpen size={13} className="ag-row-icon" />
          <span className="ag-step-verb">Exploré</span>
          <span className="ag-step-target">{String(args.path || '.')}</span>
        </>
      );
      break;
    case 'project_find':
      headerContent = (
        <>
          <Search size={13} className="ag-row-icon" />
          <span className="ag-step-verb">Recherché</span>
          <span className="ag-step-target">{String(args.query || 'fichiers')}</span>
        </>
      );
      break;
    case 'project_create_directory':
      headerContent = (
        <>
          <FolderOpen size={13} className="ag-row-icon" />
          <span className="ag-step-verb">Dossier créé</span>
          <span className="ag-step-target">{String(args.path || '')}</span>
        </>
      );
      break;
    case 'project_run_command':
      headerContent = (
        <>
          <span className="ag-step-verb">{step.interrupted ? 'Commande interrompue · résultat inconnu' : observation?.startsWith('Erreur') ? 'Commande impossible' : commandResult?.interrupted ? 'Commande interrompue' : commandResult?.timedOut ? 'Commande expirée' : observation ? 'Commande exécutée' : 'Commande en cours ou résultat inconnu'}</span>
          <span className="ag-step-target mono">{String(args.command || '').slice(0, 64)}</span>
          {dur && <span className="ag-step-dur">{dur}</span>}
        </>
      );
      break;
    case 'browser_search':
      headerContent = (
        <>
          <Search size={13} className="ag-row-icon" />
          <span className="ag-step-verb">Recherche web · {String(args.query || '').slice(0, 56)}</span>
        </>
      );
      break;
    case 'browser_navigate':
      headerContent = (
        <>
          <Globe size={13} className="ag-row-icon" />
          <span className="ag-step-verb">{step.interrupted?'Navigation interrompue · résultat inconnu':'Ouvert'} {String(args.url || '').replace(/^https?:\/\//, '').slice(0, 56)}</span>
        </>
      );
      break;
    case 'browser_inspect':
      headerContent = (
        <>
          <Compass size={13} className="ag-row-icon" />
          <span className="ag-step-verb">Inspecté la page web</span>
        </>
      );
      break;
    case 'browser_click':
      headerContent = (
        <>
          <Globe size={13} className="ag-row-icon" />
          <span className="ag-step-verb">{step.interrupted?'Clic interrompu · résultat inconnu':'Cliqué dans la page'} (élément #{args.index ?? 0})</span>
        </>
      );
      break;
    case 'browser_type':
      headerContent = (
        <>
          <Globe size={13} className="ag-row-icon" />
          <span className="ag-step-verb">{step.interrupted?'Saisie interrompue · résultat inconnu':'Saisi'} « {String(args.text || '').slice(0, 36)} »</span>
        </>
      );
      break;
    case 'browser_press_enter':
      headerContent = (
        <>
          <Globe size={13} className="ag-row-icon" />
          <span className="ag-step-verb">Validé dans le navigateur</span>
        </>
      );
      break;
    case 'browser_images':
      headerContent = (
        <>
          <Globe size={13} className="ag-row-icon" />
          <span className="ag-step-verb">Analysé les images de la page</span>
        </>
      );
      break;
    case 'compact_context':
      headerContent = (
        <>
          <Minimize2 size={13} className="ag-row-icon" />
          <span className="ag-step-verb">
            Contexte compacté{args.reason ? ` (${args.reason})` : ''}
            {args.beforeTokens && args.afterTokens
              ? ` · ${Number(args.beforeTokens).toLocaleString('fr-FR')} → ${Number(args.afterTokens).toLocaleString('fr-FR')} tok`
              : ''}
          </span>
        </>
      );
      break;
    case 'task_wait':
      headerContent = (
        <>
          <Clock size={13} className="ag-row-icon" />
          <span className="ag-step-verb">Attente programmée · {args.seconds}s</span>
        </>
      );
      break;
    case 'task_search_history':
      headerContent = (
        <>
          <Search size={13} className="ag-row-icon" />
          <span className="ag-step-verb">Historique · {String(args.query || '')}</span>
        </>
      );
      break;
    case 'task_read_result':
      headerContent = <><FileText size={13} className="ag-row-icon" /><span className="ag-step-verb">Lecture de la suite d’un résultat</span></>;
      break;
    default:
      headerContent = (
        <>
          <Sparkles size={13} className="ag-row-icon" />
          <span className="ag-step-verb">{step.rawAction.split('\n')[0].slice(0, 78)}</span>
        </>
      );
  }

  return (
    <div className="ag-step-item">
      <button
        type="button"
        className="ag-step-row"
        onClick={() => hasDetail && setManualOpen(!open)}
        aria-expanded={open}
      >
        {headerContent}
        {hasDetail && <ChevronRight size={12} className={'ag-chevron ' + (open ? 'open' : '')} />}
      </button>
      {open && hasDetail && (() => {
        const detail = commandResult ? `${commandResult.output||''}${commandResult.omittedCharacters?`\n[${commandResult.omittedCharacters} caractères précédents omis]`:''}${commandResult.warning?`\n${commandResult.warning}`:`\nCode de sortie : ${commandResult.exitCode ?? 'inconnu'}`}` : observation || (step.liveOutput ? `${step.liveOmitted?`[${step.liveOmitted} caractères précédents omis]\n`:''}${step.liveOutput}` : step.rawAction);
        const total = step.originalLength || detail.length;
        return <div><pre className="ag-step-detail">{detail.slice(0, detailLimit)}</pre>
          {detailLimit < detail.length && <button type="button" className="text-button" onClick={() => setDetailLimit(n => n + 12000)}>Afficher la suite · {Math.max(0, detail.length - detailLimit).toLocaleString('fr-FR')} caractères restants</button>}
          {total > detail.length && <div className="ag-partial-label">Résultat tronqué à l’enregistrement : {detail.length.toLocaleString('fr-FR')} caractères conservés sur {total.toLocaleString('fr-FR')}.</div>}
        </div>;
      })()}
    </div>
  );
}

export function TurnActivityGroup({
  group,
  isLive,
  paused,
  planProgress,
  onReviewDiff,
}: {
  group: Extract<TimelineEntry, { type: 'activity-group' }>;
  isLive: boolean;
  paused?: boolean;
  planProgress?: { done: number; total: number };
  onReviewDiff: () => void;
}) {
  const [manualOpen, setManualOpen] = useState<boolean | null>(null);
  const open = manualOpen !== null ? manualOpen : isLive || !!paused;

  const dur = formatDuration(group.totalMs);
  const stepCount = group.steps.length;
  const onlyThink = stepCount === 1 && group.steps[0].kind === 'thinking';

  if (onlyThink && !isLive && group.edits.length === 0) {
    return <SingleStepView step={group.steps[0]} />;
  }

  const totalAdded = group.edits.reduce((s, e) => s + e.added, 0);
  const totalRemoved = group.edits.reduce((s, e) => s + e.removed, 0);

  return (
    <div className="ag-activity-block">
      <div className="ag-group-header-row">
        <button
          type="button"
          className={'ag-group-toggle ' + (isLive ? 'live' : '')}
          onClick={() => setManualOpen(!open)}
          aria-expanded={open}
        >
          <span>
            {isLive
              ? `Exécution en cours${dur ? ` · ${dur}` : ''}`
              : dur
              ? `A travaillé pendant ${dur}`
              : `${stepCount} étape${stepCount > 1 ? 's' : ''} effectuée${stepCount > 1 ? 's' : ''}`}
          </span>
          <ChevronRight size={13} className={'ag-chevron ' + (open ? 'open' : '')} />
          {!isLive && dur && stepCount > 0 && (
            <span className="ag-group-meta">
              · {stepCount} étape{stepCount > 1 ? 's' : ''}
            </span>
          )}
          {planProgress && planProgress.total > 0 && (
            <span className="ag-group-meta">
              · {planProgress.done}/{planProgress.total} jalons
            </span>
          )}
        </button>
      </div>
      {open && (
        <div className="ag-group-children">
          {group.steps.map(step => (
            <SingleStepView key={step.id} step={step} />
          ))}
        </div>
      )}
      {group.edits.length > 0 && (
        <div className="ag-files-changed-card">
          <button type="button" className="ag-files-summary" onClick={() => setManualOpen(!open)}>
            <span>
              {group.edits.length} fichier{group.edits.length > 1 ? 's' : ''} modifié{group.edits.length > 1 ? 's' : ''}
            </span>
            <span className="ag-diff-counts">
              <span className="diff-plus">+{totalAdded}</span>
              <span className="diff-minus">-{totalRemoved}</span>
            </span>
            <ChevronRight size={13} className={'ag-chevron ' + (open ? 'open' : '')} />
          </button>
          <button type="button" className="ag-review-btn" onClick={onReviewDiff}>
            <FileText size={13} />
            <span>Examiner</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function SubagentInlineCard({
  entry,
  record,
  liveProgress,
}: {
  entry: Extract<TimelineEntry, { type: 'subagent' }>;
  record?: SubagentRecord;
  liveProgress?: string;
}) {
  const isRunning = record ? ['running', 'queued'].includes(record.status) : false;
  const [open, setOpen] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const actionEvents = (record?.events || []).filter(e => e.kind === 'action' || e.kind === 'thinking');

  return (
    <div className="ag-subagent-inline">
      <button
        type="button"
        className={'ag-step-row ag-subagent-header ' + (isRunning ? 'shimmer-row' : '')}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <Globe size={13} className="ag-row-icon" />
        <span className="ag-step-verb">
          {isRunning ? 'Sous-agent en cours · ' : 'Sous-agent démarré · '}
          {entry.objective}
        </span>
        <ChevronRight size={12} className={'ag-chevron ' + (open ? 'open' : '')} />
      </button>
      {open && (
        <div className="ag-subagent-steps">
          {actionEvents.map((ev, idx) => {
            const desc = describeSubagentEvent(ev);
            return (
              <div key={idx} className="ag-subagent-step-line">
                <span className="ag-subagent-badge">{desc.icon}</span>
                <span className="ag-subagent-text">{desc.label}</span>
              </div>
            );
          })}
          {isRunning && (
            <div className="ag-subagent-step-line shimmer-row">
              <span className="ag-subagent-badge spin">
                <Loader2 size={11} />
              </span>
              <span className="ag-subagent-text">{liveProgress || 'Exécution en cours…'}</span>
            </div>
          )}
          {!actionEvents.length && !isRunning && (
            <div className="ag-subagent-step-line">
              <span className="ag-subagent-badge">
                <Layers size={11} />
              </span>
              <span className="ag-subagent-text">{record?.status || 'Délégué'}</span>
            </div>
          )}
        </div>
      )}
      {record?.result && (
        <div className="ag-subagent-reply">
          <button
            type="button"
            className="ag-step-row"
            onClick={() => setReplyOpen(!replyOpen)}
            aria-expanded={replyOpen}
          >
            <span className="ag-subagent-badge">
              <Check size={11} />
            </span>
            <span className="ag-step-verb">Rapport du sous-agent · {entry.objective.slice(0, 44)}</span>
            <ChevronRight size={12} className={'ag-chevron ' + (replyOpen ? 'open' : '')} />
          </button>
          {replyOpen && <div className="ag-think-body">{record.result}</div>}
        </div>
      )}
    </div>
  );
}

export function PlanChecklistCard({ steps }: { steps: StepPlanItem[] }) {
  if (!steps.length) return null;
  return (
    <div className="ag-plan-card" role="region" aria-label="Plan de la tâche">
      {steps.map((s, idx) => (
        <div key={idx} className={'ag-plan-row status-' + s.status}>
          <span className="ag-plan-icon">
            {s.status === 'done' ? (
              <CheckCircle2 size={15} />
            ) : s.status === 'in_progress' ? (
              <span className="ag-dots-spinner" aria-hidden="true">
                <i /><i /><i /><i />
              </span>
            ) : (
              <Circle size={15} />
            )}
          </span>
          <span className="ag-plan-title">{s.title}</span>
        </div>
      ))}
    </div>
  );
}

export function AssistantFooter({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="ag-msg-footer">
      <button
        type="button"
        className="ag-msg-action"
        title="Copier la réponse"
        onClick={() => {
          navigator.clipboard?.writeText(content).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          }).catch(() => {});
        }}
      >
        {copied ? <Check size={12} /> : <Copy size={12} />}
        <span>{copied ? 'Copié' : 'Copier'}</span>
      </button>
    </div>
  );
}

export function LiveAgentFooter({
  status,
  live,
}: {
  status: string;
  live?: { content: string; thinking?: string; thinkingMs?: number; isThinking?: boolean; toolCount: number };
}) {
  const [elapsed, setElapsed] = useState(0);
  const [thinkOpen, setThinkOpen] = useState(false);

  useEffect(() => {
    setElapsed(0);
    const t = setInterval(() => setElapsed(s => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const parsed = splitThinkingText(live?.content || '');
  const thinkingText = [live?.thinking, parsed.thinking].filter(Boolean).join('\n').trim();
  const visibleContent = parsed.content;
  const isThinkingNow = Boolean(live?.isThinking || parsed.openThink || (thinkingText && !visibleContent && !live?.toolCount));

  const statusIcon = status.startsWith('Navigateur') ? (
    <Globe size={14} className="ag-live-badge" />
  ) : status.startsWith('Outil') ? (
    <Terminal size={14} className="ag-live-badge" />
  ) : (
    <Loader2 size={14} className="ag-live-badge spin-svg" />
  );

  const isGenericThinkStatus = !status || status.startsWith('Réflexion locale');
  const bottomLabel = live?.toolCount
    ? `Préparation de ${live.toolCount} action${live.toolCount > 1 ? 's' : ''}…`
    : !isGenericThinkStatus
    ? status
    : isThinkingNow && thinkingText
    ? ''
    : status || 'Réflexion en cours…';
  const loadPercent = status.startsWith('Chargement du modèle') ? status.match(/\b(\d{1,3})%/) : null;

  return (
    <div className="ag-live-zone">
      {thinkingText && (
        <div className="ag-step-item">
          <button
            type="button"
            className={'ag-step-row ' + (isThinkingNow ? 'shimmer-row' : '')}
            onClick={() => setThinkOpen(!thinkOpen)}
            aria-expanded={thinkOpen}
          >
            <Sparkles size={13} className="ag-row-icon" />
            <span className={isThinkingNow ? 'ag-shimmer-text' : 'ag-step-verb'}>
              {isThinkingNow
                ? `Réflexion en cours… ${live?.thinkingMs ? formatDuration(live.thinkingMs) : elapsed ? `${elapsed}s` : ''}`
                : `Réflexion${live?.thinkingMs ? ` pendant ${formatDuration(live.thinkingMs)}` : ''}`}
            </span>
            <ChevronRight size={12} className={'ag-chevron ' + (thinkOpen ? 'open' : '')} />
          </button>
          {thinkOpen && <div className="ag-think-body">{thinkingText}</div>}
        </div>
      )}
      {visibleContent && (
        <div className="message assistant live-response">
          <div className="answer">
            <FormattedAnswer content={visibleContent} streaming />
          </div>
        </div>
      )}
      {bottomLabel && (
        <div className="ag-live-status-line">
          {statusIcon}
          <span className="ag-shimmer-text">{bottomLabel}</span>
          {elapsed >= 2 && <span className="ag-step-dur">{elapsed}s</span>}
        </div>
      )}
      {loadPercent && <div className="ag-loading-track" role="progressbar" aria-label="Chargement du modèle" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(loadPercent[1])}><span style={{ width: `${Math.min(100, Number(loadPercent[1]))}%` }} /></div>}
    </div>
  );
}
