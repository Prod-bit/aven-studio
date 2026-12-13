import React from 'react';
import { Cloud, Cpu } from 'lucide-react';
import { BRAND_COLOR_DATA_URLS, BRAND_MONO_SVGS } from './BrandSvgs';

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
  if (/kimi|moonshot/.test(s)) return 'kimi';
  if (/qwen|qwq/.test(s)) return 'qwen';
  if (/claude|anthropic/.test(s)) return 'anthropic';
  if (/deepseek/.test(s)) return 'deepseek';
  if (/gemma/.test(s)) return 'gemma';
  if (/gemini/.test(s)) return 'gemini';
  if (/nemotron|nvidia\//.test(s)) return 'nvidia';
  if (/llama|meta\//.test(s)) return 'meta';
  if (/mistral|codestral|devstral|mixtral|pixtral|ministral/.test(s)) return 'mistral';
  if (/grok|xai/.test(s)) return 'xai';
  if (/(^|[/-])(gpt|o1|o3|o4|chatgpt)|openai\//.test(s)) return 'openai';
  if (/minimax/.test(s)) return 'minimax';
  if (/glm-|zhipu|z-ai\//.test(s)) return 'glm';
  if (/perplexity|pplx/.test(s)) return 'perplexity';
  if (/stepfun|step-/.test(s)) return 'stepfun';
  if (/\bphi[-_]?[234]|microsoft\//.test(s)) return 'phi';
  if (/starcoder|bigcode|huggingface/.test(s)) return 'huggingface';
  if (/ollama/.test(s)) return 'ollama';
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

const BRAND_ALIAS: Record<string, string> = {
  anthropic: 'claude',
  xai: 'grok',
  glm: 'zhipu',
  phi: 'microsoft',
};

export function ProviderIcon({ provider, size = 15 }: { provider?: string; size?: number }) {
  const key = BRAND_ALIAS[provider || ''] || provider || '';
  const colorUrl = BRAND_COLOR_DATA_URLS[key];
  if (colorUrl) {
    return (
      <img
        src={colorUrl}
        alt=""
        width={size}
        height={size}
        className={`brand-img-icon prov-${key}`}
        draggable={false}
      />
    );
  }
  const monoSvg = BRAND_MONO_SVGS[key];
  if (monoSvg) {
    return (
      <span
        className={`brand-mono-icon prov-${key}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: monoSvg }}
      />
    );
  }
  if (key === 'custom') return <Cloud size={size} className="prov-svg prov-custom" />;
  return <Cpu size={size} className="prov-svg prov-local" />;
}
