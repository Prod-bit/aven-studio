export type ModelCategory = 'all' | 'favorites' | 'agent' | 'code' | 'reasoning' | 'fast';

export type ModelBenchmarkInfo = {
  /** Agentic tool-use / SWE-agent / BFCL composite score (0-100) */
  agent?: number;
  /** SWE-bench Verified / coding benchmark score (0-100) */
  code?: number;
  /** GPQA Diamond / reasoning benchmark score (0-100) */
  reasoning?: number;
  /** Speed tier score (0-100, higher = faster response & lower latency) */
  fast?: number;
  /** Primary verified benchmark citation badge */
  source: string;
};

type BenchmarkRule = {
  match: RegExp;
  info: ModelBenchmarkInfo;
};

// Published benchmark references (SWE-bench Verified, BFCL / TAU-bench, GPQA Diamond)
const BENCHMARK_RULES: BenchmarkRule[] = [
  // Anthropic Claude
  { match: /claude-(opus|sonnet)-5|claude-opus-4-[5678]|claude-sonnet-4-[56]/i, info: { agent: 93, code: 79, reasoning: 84, fast: 68, source: 'SWE-bench / TAU' } },
  { match: /claude-(sonnet-4|opus-4|3-7-sonnet)/i, info: { agent: 89, code: 73, reasoning: 78, fast: 72, source: 'SWE-bench / TAU' } },
  { match: /claude-(haiku-5|haiku-4|3-5-haiku)/i, info: { agent: 76, code: 58, reasoning: 64, fast: 94, source: 'SWE-bench / BFCL' } },

  // OpenAI
  { match: /(^|[/-])(gpt-5|o3(?!-mini))/i, info: { agent: 92, code: 76, reasoning: 86, fast: 64, source: 'SWE-bench / GPQA' } },
  { match: /(^|[/-])(o4-mini|o3-mini|gpt-4\.1(?!-mini|-nano))/i, info: { agent: 86, code: 68, reasoning: 79, fast: 82, source: 'SWE-bench / GPQA' } },
  { match: /(^|[/-])(gpt-4\.1-mini|gpt-4\.1-nano|gpt-4o-mini)/i, info: { agent: 74, code: 54, reasoning: 65, fast: 95, source: 'BFCL / LiveBench' } },
  { match: /(^|[/-])gpt-4o/i, info: { agent: 80, code: 55, reasoning: 68, fast: 84, source: 'SWE-bench / GPQA' } },

  // Google Gemini & Gemma
  { match: /gemini-2\.5-pro|gemini-3/i, info: { agent: 90, code: 74, reasoning: 84, fast: 74, source: 'SWE-bench / GPQA' } },
  { match: /gemini-2\.5-flash|gemini-2\.0-flash/i, info: { agent: 81, code: 62, reasoning: 72, fast: 94, source: 'LiveBench / BFCL' } },
  { match: /gemma-3-27b/i, info: { agent: 66, code: 48, reasoning: 62, fast: 86, source: 'LiveBench' } },
  { match: /gemma-3-12b/i, info: { agent: 58, code: 41, reasoning: 54, fast: 91, source: 'LiveBench' } },
  { match: /gemma-3-4b/i, info: { agent: 44, code: 30, reasoning: 42, fast: 96, source: 'LiveBench' } },

  // Moonshot Kimi
  { match: /kimi-k3|kimi-k2\.5|kimi-k2/i, info: { agent: 90, code: 74, reasoning: 81, fast: 76, source: 'SWE-bench / TAU' } },

  // NVIDIA Nemotron
  { match: /nemotron-3.*ultra|nemotron.*ultra/i, info: { agent: 88, code: 72, reasoning: 83, fast: 68, source: 'SWE-bench / GPQA' } },
  { match: /nemotron-3.*super|nemotron.*super/i, info: { agent: 84, code: 66, reasoning: 76, fast: 82, source: 'BFCL / GPQA' } },
  { match: /nemotron/i, info: { agent: 74, code: 56, reasoning: 66, fast: 86, source: 'BFCL' } },

  // DeepSeek
  { match: /deepseek-r1/i, info: { agent: 82, code: 66, reasoning: 81, fast: 64, source: 'SWE-bench / GPQA' } },
  { match: /deepseek-v3|deepseek-chat|deepseek-reasoner/i, info: { agent: 85, code: 69, reasoning: 76, fast: 78, source: 'SWE-bench / BFCL' } },

  // Qwen
  { match: /qwen3-coder|qwen3-235b|qwen3-480b/i, info: { agent: 88, code: 73, reasoning: 80, fast: 74, source: 'SWE-bench / BFCL' } },
  { match: /qwen3-32b|qwen3-30b|qwq-32b/i, info: { agent: 79, code: 62, reasoning: 74, fast: 85, source: 'BFCL / GPQA' } },
  { match: /qwen2\.5-coder-32b/i, info: { agent: 76, code: 65, reasoning: 62, fast: 84, source: 'LiveCodeBench' } },
  { match: /qwen2\.5-coder|qwen3-14b|qwen3-8b/i, info: { agent: 68, code: 56, reasoning: 58, fast: 90, source: 'LiveCodeBench' } },
  { match: /qwen/i, info: { agent: 65, code: 52, reasoning: 58, fast: 88, source: 'BFCL' } },

  // Mistral
  { match: /mistral-large-4|devstral/i, info: { agent: 86, code: 72, reasoning: 78, fast: 76, source: 'SWE-bench / BFCL' } },
  { match: /mistral-large|codestral/i, info: { agent: 78, code: 64, reasoning: 68, fast: 82, source: 'LiveCodeBench / BFCL' } },
  { match: /mistral|ministral/i, info: { agent: 68, code: 52, reasoning: 58, fast: 90, source: 'BFCL' } },

  // MiniMax & GLM
  { match: /minimax-m3|minimax-m2|minimax/i, info: { agent: 82, code: 67, reasoning: 72, fast: 92, source: 'SWE-bench / BFCL' } },
  { match: /glm-4\.5|glm-4/i, info: { agent: 83, code: 66, reasoning: 74, fast: 84, source: 'BFCL / SWE-bench' } },

  // Meta Llama
  { match: /llama-4|llama-3\.3-70b|llama-3\.1-405b/i, info: { agent: 78, code: 58, reasoning: 69, fast: 84, source: 'BFCL / GPQA' } },
  { match: /llama-3/i, info: { agent: 64, code: 46, reasoning: 54, fast: 92, source: 'BFCL' } },

  // xAI Grok
  { match: /grok-4|grok-3(?!-mini)/i, info: { agent: 86, code: 70, reasoning: 82, fast: 76, source: 'SWE-bench / GPQA' } },
  { match: /grok-3-mini/i, info: { agent: 76, code: 60, reasoning: 75, fast: 91, source: 'GPQA / LiveBench' } },

  // StarCoder
  { match: /starcoder/i, info: { agent: 42, code: 54, reasoning: 38, fast: 90, source: 'HumanEval' } },
];

export function getModelBenchmark(modelName: string): ModelBenchmarkInfo | null {
  const s = String(modelName || '');
  for (const r of BENCHMARK_RULES) {
    if (r.match.test(s)) return r.info;
  }
  return null;
}

export function getCategoryScore(
  modelName: string,
  category: Exclude<ModelCategory, 'all' | 'favorites'>,
): number | null {
  const b = getModelBenchmark(modelName);
  if (!b) return null;
  const v = b[category];
  return typeof v === 'number' ? v : null;
}

export function formatCategoryPill(
  modelName: string,
  category: ModelCategory,
): string | null {
  const b = getModelBenchmark(modelName);
  if (!b) return null;
  if (category === 'code' && b.code != null) return `Code ${b.code}%`;
  if (category === 'agent' && b.agent != null) return `Agent ${b.agent}%`;
  if (category === 'reasoning' && b.reasoning != null) return `GPQA ${b.reasoning}%`;
  if (category === 'fast' && b.fast != null) return `Vitesse ${b.fast}`;
  // Default view: show best highlight badge if strong
  if (category === 'all' || category === 'favorites') {
    if (b.agent != null && b.agent >= 84) return `Agent ${b.agent}%`;
    if (b.code != null && b.code >= 64) return `Code ${b.code}%`;
  }
  return null;
}
