import React from 'react';

type LocalModel = { name: string; path: string; size: number; cloud?: boolean; format?: string; localService?: string; vision?: boolean };
const uses = [
  { label: 'Code', query: 'coder', note: 'Privilégiez un modèle instruct spécialisé en code et capable d’utiliser des outils.' },
  { label: 'Recherche', query: 'instruct', note: 'Choisissez un modèle instruct capable d’utiliser les outils pour naviguer et synthétiser.' },
  { label: 'Conversation', query: 'instruct', note: 'Un modèle instruct compact est un bon point de départ pour discuter.' },
  { label: 'Vision', query: 'vision', note: 'La vision nécessite un modèle compatible et, pour GGUF, son fichier mmproj correspondant.' },
];
export function ModelGuide({ ram, arch, models, offline, onSearch, onChoose, onSelect }: { ram?: number; arch?: string; models: LocalModel[]; offline?: boolean; onSearch: (query: string) => void; onChoose: (repo: string) => void; onSelect: (path: string) => void }) {
  const [selected, setSelected] = React.useState<number | null>(null);
  const compact = !ram || ram < 12e9;
  const suggestion = selected === 0
    ? { label: compact ? 'Qwen2.5 Coder 3B' : 'Qwen2.5 Coder 7B', repo: compact ? 'Qwen/Qwen2.5-Coder-3B-Instruct-GGUF' : 'Qwen/Qwen2.5-Coder-7B-Instruct-GGUF' }
    : selected === 3 ? { label: 'Qwen2.5 VL 3B', repo: 'ggml-org/Qwen2.5-VL-3B-Instruct-GGUF' }
    : selected !== null ? { label: 'Qwen2.5 Instruct 3B', repo: 'Qwen/Qwen2.5-3B-Instruct-GGUF' } : null;
  const installed = models.filter(m => !m.cloud && m.size > 0 && (!ram || m.size < ram * .6))
    .filter(m => selected === 0 ? /coder|code/i.test(m.name) : selected === 3 ? m.vision === true : selected !== null)
    .sort((a,b) => a.size - b.size).slice(0,2);
  return <section className="model-guide" aria-label="Guide de choix d’un modèle">
    <strong>Choisir pour votre Mac</strong>
    <p>{ram ? `${(ram / 1024**3).toFixed(0)} Gio de mémoire totale` : 'Mémoire non détectée'}{arch ? ` · ${arch === 'arm64' ? 'Apple Silicon' : arch}` : ''}. Le modèle, le contexte et les autres applications partagent cette mémoire.</p>
    <div className="model-guide-uses">{uses.map((use,i) => <button key={use.label} type="button" className={selected === i ? 'selected' : ''} onClick={() => {setSelected(i);onSearch(use.query)}}>{use.label}</button>)}</div>
    <p>{selected === null ? 'Choisissez un usage pour voir des pistes adaptées.' : uses[selected].note}</p>
    {installed.map(m => <div key={m.path}><button type="button" className="model-guide-suggestion" onClick={() => onSelect(m.path)}>Utiliser {m.name} · {(m.size/1e9).toFixed(1)} Go · déjà installé →</button></div>)}
    {suggestion && !offline && <div><button className="model-guide-suggestion" type="button" onClick={() => onChoose(suggestion.repo)}>Voir {suggestion.label} sur Hugging Face →</button></div>}
    {offline && <p>Les suggestions à télécharger seront disponibles avec une connexion.</p>}
    {selected !== null && <p>La taille du fichier ne comprend pas toute la mémoire nécessaire ; la vitesse et la compatibilité des outils dépendent du modèle.</p>}
  </section>;
}
export function modelSizeAdvice(size?: number, ram?: number): string {
  if (!size || !ram) return 'Mémoire nécessaire à vérifier';
  const ratio = size / ram;
  if (ratio >= 0.8) return 'Très volumineux pour ce Mac : risque élevé de manque de mémoire';
  if (ratio >= 0.55) return 'Volumineux pour ce Mac : gardez de la mémoire libre';
  return 'Taille de départ raisonnable ; la mémoire nécessaire sera supérieure au fichier';
}
