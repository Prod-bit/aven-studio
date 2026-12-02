import React from 'react';
import { Cloud, Cpu } from 'lucide-react';

export function detectProviderHint(apiKey: string, name = ''): { id: string; label: string } | null {
  const k = apiKey.trim();
  const h = name.toLowerCase();
  if (k.startsWith('sk-ant-') || /anthropic|claude/.test(h)) return { id: 'anthropic', label: 'Anthropic (Claude)' };
  if (k.startsWith('AIza') || /gemini|google/.test(h)) return { id: 'gemini', label: 'Google Gemini' };
  if (k.startsWith('sk-or-') || /openrouter/.test(h)) return { id: 'openrouter', label: 'OpenRouter' };
  if (k.startsWith('xai-') || /\bxai\b|grok/.test(h)) return { id: 'xai', label: 'xAI (Grok)' };
  if (k.startsWith('gsk_') || /groq/.test(h)) return { id: 'groq', label: 'Groq' };
  if (/deepseek/.test(h)) return { id: 'deepseek', label: 'DeepSeek' };
  if (/mistral|codestral/.test(h)) return { id: 'mistral', label: 'Mistral' };
  if (k.startsWith('sk-') || /openai|gpt/.test(h)) return { id: 'openai', label: 'OpenAI' };
  return null;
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
    case 'custom':
      return <Cloud size={size} className="prov-svg prov-custom" />;
    default:
      return <Cpu size={size} className="prov-svg prov-local" />;
  }
}
