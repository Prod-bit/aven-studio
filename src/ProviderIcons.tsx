import React from 'react';
import { Cloud, Cpu } from 'lucide-react';

export function detectProviderHint(apiKey: string, name = ''): { id: string; label: string } | null {
  const k = apiKey.trim();
  const h = name.toLowerCase();
  if (k.startsWith('sk-ant-') || /anthropic|claude/.test(h)) return { id: 'anthropic', label: 'Anthropic (Claude)' };
  if (k.startsWith('AIza') || /gemini|google/.test(h)) return { id: 'gemini', label: 'Google Gemini' };
  if (k.startsWith('sk-or-') || /openrouter/.test(h)) return { id: 'openrouter', label: 'OpenRouter' };
  if (k.startsWith('nvapi-') || /nvidia|\bnim\b/.test(h)) return { id: 'nvidia', label: 'NVIDIA NIM' };
  if (k.startsWith('xai-') || /\bxai\b|grok/.test(h)) return { id: 'xai', label: 'xAI (Grok)' };
  if (k.startsWith('gsk_') || /groq/.test(h)) return { id: 'groq', label: 'Groq' };
  if (/deepseek/.test(h)) return { id: 'deepseek', label: 'DeepSeek' };
  if (/mistral|codestral/.test(h)) return { id: 'mistral', label: 'Mistral' };
  if (k.startsWith('sk-') || /openai|gpt/.test(h)) return { id: 'openai', label: 'OpenAI' };
  return null;
}

export function detectModelBrand(modelName = '', fallbackProvider = ''): string {
  const s = String(modelName || '').toLowerCase();
  if (/qwen|qwq/.test(s)) return 'qwen';
  if (/claude|anthropic/.test(s)) return 'anthropic';
  if (/deepseek/.test(s)) return 'deepseek';
  if (/gemini|gemma/.test(s)) return 'gemini';
  if (/llama|meta\//.test(s) && !/nemotron/.test(s)) return 'meta';
  if (/nemotron|nvidia\//.test(s)) return 'nvidia';
  if (/mistral|codestral|devstral|mixtral|pixtral|ministral/.test(s)) return 'mistral';
  if (/kimi|moonshot/.test(s)) return 'kimi';
  if (/grok|xai/.test(s)) return 'xai';
  if (/(^|[/-])(gpt|o1|o3|o4|chatgpt)|openai\//.test(s)) return 'openai';
  if (/minimax/.test(s)) return 'minimax';
  if (/glm-|zhipu/.test(s)) return 'glm';
  if (/\bphi[-_]?[234]|microsoft\//.test(s)) return 'phi';
  return fallbackProvider || 'local';
}

export function MacFolderIcon({ size = 16, muted = false }: { size?: number; muted?: boolean }) {
  if (muted) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="mac-folder-icon muted">
        <path
          d="M3.5 6.8A2.3 2.3 0 0 1 5.8 4.5h3.7c.7 0 1.35.33 1.78.88l.92 1.17c.24.3.6.48.98.48h5.02a2.3 2.3 0 0 1 2.3 2.3v8.17a2.3 2.3 0 0 1-2.3 2.3H5.8a2.3 2.3 0 0 1-2.3-2.3V6.8Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="mac-folder-icon">
      <defs>
        <linearGradient id="macFolderTop" x1="12" y1="4" x2="12" y2="11" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6EC1FF" />
          <stop offset="1" stopColor="#45A2F8" />
        </linearGradient>
        <linearGradient id="macFolderBody" x1="12" y1="8" x2="12" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#58B6FF" />
          <stop offset="1" stopColor="#2B8AEF" />
        </linearGradient>
      </defs>
      <path
        d="M3 6.6A2.1 2.1 0 0 1 5.1 4.5h4.1c.66 0 1.28.31 1.68.84l.9 1.18c.24.31.6.48.99.48H18.9A2.1 2.1 0 0 1 21 9.1v2.4H3V6.6Z"
        fill="url(#macFolderTop)"
      />
      <rect x="2.6" y="8.2" width="18.8" height="11.6" rx="2.3" fill="url(#macFolderBody)" />
      <path d="M3.6 9.2h16.8" stroke="#A6DBFF" strokeOpacity=".55" strokeWidth="1" strokeLinecap="round" />
    </svg>
  );
}

export function ProviderIcon({ provider, size = 15 }: { provider?: string; size?: number }) {
  switch (provider) {
    case 'openai':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-openai">
          <path
            d="M12 3.2c2.2 0 4.1 1.4 4.8 3.4 2 .4 3.5 2.2 3.5 4.4 0 1.4-.6 2.7-1.7 3.5.3 2-.9 4-2.9 4.7-1.3.4-2.8.2-3.9-.5-1.4 1.5-3.8 1.7-5.5.5-1.1-.8-1.8-2-1.9-3.4-1.8-.9-2.7-3-2.1-5 .4-1.3 1.4-2.4 2.7-2.9-.2-2 1.1-3.9 3.1-4.5 1.3-.4 2.7-.2 3.9.5.1-.4 0-.7 0-.7Z"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.6" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
    case 'anthropic':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-anthropic">
          <path d="M14.4 5h2.7L22 19h-2.8l-1-3h-4.6l-1 3H9.8L14.4 5Zm.3 8.4h2.9l-1.45-4.4-1.45 4.4ZM7.3 5h2.6L14 19h-2.7L7.3 5Z" fill="currentColor" />
        </svg>
      );
    case 'gemini':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-gemini">
          <path
            d="M12 2.5C12.8 7.7 16.3 11.2 21.5 12C16.3 12.8 12.8 16.3 12 21.5C11.2 16.3 7.7 12.8 2.5 12C7.7 11.2 11.2 7.7 12 2.5Z"
            fill="currentColor"
          />
        </svg>
      );
    case 'qwen':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-qwen">
          <path
            d="M12 3L19.5 7.5V16.5L12 21L4.5 16.5V7.5L12 3Z"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M12 7.2L15.6 12L12 16.8L8.4 12L12 7.2Z"
            fill="currentColor"
          />
        </svg>
      );
    case 'meta':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-meta">
          <path
            d="M3.5 14.8c0-3.2 1.8-6.8 4.1-6.8 1.6 0 2.9 1.6 4.4 4.2 1.5-2.6 2.8-4.2 4.4-4.2 2.3 0 4.1 3.6 4.1 6.8 0 2-1.1 3.2-2.6 3.2-1.7 0-3-1.4-4.7-4.3l-1.2-2-1.2 2c-1.7 2.9-3 4.3-4.7 4.3-1.5 0-2.6-1.2-2.6-3.2Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'kimi':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-kimi">
          <path
            d="M15.8 4.4a7.8 7.8 0 1 0 3.8 14.3 6.2 6.2 0 0 1-3.8-14.3Z"
            fill="currentColor"
          />
          <circle cx="17.5" cy="7.5" r="1.4" fill="currentColor" />
        </svg>
      );
    case 'minimax':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-minimax">
          <path d="M4 16V8l4 4 4-4 4 4 4-4v8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'glm':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-glm">
          <path d="M5 6h14L5 18h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'phi':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-phi">
          <rect x="4" y="4" width="7" height="7" rx="1.2" fill="currentColor" />
          <rect x="13" y="4" width="7" height="7" rx="1.2" fill="currentColor" opacity=".8" />
          <rect x="4" y="13" width="7" height="7" rx="1.2" fill="currentColor" opacity=".8" />
          <rect x="13" y="13" width="7" height="7" rx="1.2" fill="currentColor" opacity=".6" />
        </svg>
      );
    case 'openrouter':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-openrouter">
          <circle cx="6" cy="12" r="2.2" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="18" cy="6.5" r="2.2" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="18" cy="17.5" r="2.2" stroke="currentColor" strokeWidth="1.8" />
          <path d="M8.2 11.2L15.8 7.4M8.2 12.8L15.8 16.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'deepseek':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-deepseek">
          <path d="M4 13.5C4 8.8 7.8 5 12.5 5c4.2 0 7.5 3 7.5 7 0 3.8-3 6.8-7.2 6.8H7.5L4 20v-6.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <circle cx="14.2" cy="10.8" r="1.3" fill="currentColor" />
        </svg>
      );
    case 'xai':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-xai">
          <path d="M5 19L19 5M6 6l12 12" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );
    case 'groq':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-groq">
          <path d="M13 3L5.5 13h5.8L10.5 21L18.5 11h-5.8L13 3Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        </svg>
      );
    case 'mistral':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-mistral">
          <path d="M4 6h4v4H4V6Zm12 0h4v4h-4V6ZM4 10h8v4H4v-4Zm8 0h8v4h-8v-4ZM4 14h4v4H4v-4Zm6 0h4v4h-4v-4Zm6 0h4v4h-4v-4Z" fill="currentColor" />
        </svg>
      );
    case 'nvidia':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="prov-svg prov-nvidia">
          <path
            d="M3.2 12.2C5.4 8.3 8.9 6.2 13 6.2c3.5 0 6.5 1.8 7.8 5.2-1.9 3.6-5.2 5.6-9.1 5.6-3.1 0-5.7-1.5-7.1-4.1"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M7.5 12c1.2-1.8 3-2.8 5.1-2.8 2 0 3.7 1 4.6 2.8-1.1 1.7-2.8 2.6-4.8 2.6-1.4 0-2.6-.5-3.4-1.5"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <circle cx="12.4" cy="11.9" r="1.3" fill="currentColor" />
        </svg>
      );
    case 'custom':
      return <Cloud size={size} className="prov-svg prov-custom" />;
    default:
      return <Cpu size={size} className="prov-svg prov-local" />;
  }
}
