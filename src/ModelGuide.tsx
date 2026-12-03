import React from 'react';

const uses = [
  { label: 'Code', query: 'coder', note: 'Cherchez un modèle instruct spécialisé en code, avec appel d’outils.' },
  { label: 'Recherche', query: 'instruct', note: 'Choisissez un modèle instruct avec appel d’outils pour naviguer et synthétiser.' },
  { label: 'Conversation', query: 'instruct', note: 'Un modèle instruct compact est un bon point de départ pour discuter.' },
  { label: 'Vision', query: 'vision', note: 'Vérifiez sur la fiche la compatibilité avec llama.cpp et téléchargez le fichier mmproj correspondant.' },
];

export function ModelGuide({ ram, onSearch, onChoose }: { ram?: number; onSearch: (query: string) => void; onChoose: (repo: string) => void }) {
  const [selected, setSelected] = React.useState<number | null>(null);
  const compact = !ram || ram < 12e9;
  const suggestions = selected === 0
    ? [{ label: compact ? 'Qwen2.5 Coder 3B' : 'Qwen2.5 Coder 7B', repo: compact ? 'Qwen/Qwen2.5-Coder-3B-Instruct-GGUF' : 'Qwen/Qwen2.5-Coder-7B-Instruct-GGUF' }]
    : selected === 3
      ? [{ label: 'Qwen2.5 VL 3B', repo: 'ggml-org/Qwen2.5-VL-3B-Instruct-GGUF' }]
      : selected !== null ? [{ label: 'Qwen2.5 Instruct 3B', repo: 'Qwen/Qwen2.5-3B-Instruct-GGUF' }] : [];
  return <section className="model-guide" aria-label="Guide de choix d’un modèle">
    <strong>Quel modèle choisir ?</strong>
    <div className="model-guide-uses">{uses.map((use, i) => <button key={use.label} type="button" className={selected === i ? 'selected' : ''} onClick={() => { setSelected(i); onSearch(use.query); }}>{use.label}</button>)}</div>
    <p>{selected === null ? 'Choisissez un usage pour voir une suggestion et lancer une recherche.' : uses[selected].note} {ram ? `Mémoire totale du Mac : ${(ram / 1e9).toFixed(0)} Go.` : ''} La mémoire disponible, la fenêtre de contexte et les autres apps influencent le résultat.</p>
    {suggestions.map(model => <button className="model-guide-suggestion" type="button" key={model.repo} onClick={() => onChoose(model.repo)}>Voir {model.label} →</button>)}
  </section>;
}

export function modelSizeAdvice(size?: number, ram?: number): string {
  if (!size || !ram) return 'Mémoire nécessaire à vérifier';
  const ratio = size / ram;
  if (ratio >= 0.8) return 'Très volumineux pour ce Mac : risque élevé de manque de mémoire';
  if (ratio >= 0.55) return 'Volumineux pour ce Mac : gardez de la mémoire libre';
  return 'Taille de départ raisonnable ; la mémoire nécessaire sera supérieure au fichier';
}
