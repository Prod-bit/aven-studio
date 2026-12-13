const PROVIDER_TIER_DEFAULTS = {
  nvidia: { rpm: 40, label: "40 req/min (NIM gratuit)" },
  groq: { rpm: 30, label: "30 req/min (Groq gratuit)" },
  gemini: { rpm: 15, label: "15 req/min (Gemini gratuit)" },
  openrouter: { rpm: 20, label: "20 req/min (OpenRouter)" },
};

function parseDurationMs(raw) {
  if (!raw) return 0;
  const s = String(raw).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s) * 1000);
  let total = 0;
  for (const m of s.matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h)/gi)) {
    const val = Number(m[1]);
    const unit = m[2].toLowerCase();
    if (unit === "ms") total += val;
    else if (unit === "s") total += val * 1000;
    else if (unit === "m") total += val * 60000;
    else if (unit === "h") total += val * 3600000;
  }
  if (total > 0) return Math.round(total);
  const parsedDate = Date.parse(s);
  if (Number.isFinite(parsedDate)) return Math.max(0, parsedDate - Date.now());
  return 0;
}

function extractRateHeaders(headers) {
  if (!headers || typeof headers.get !== "function") return null;
  const get = (names) => {
    for (const n of names) {
      const v = headers.get(n);
      if (v !== null && v !== undefined && String(v).trim() !== "") return String(v).trim();
    }
    return "";
  };
  const limitReq = Number(get(["x-ratelimit-limit-requests", "anthropic-ratelimit-requests-limit", "ratelimit-limit"]));
  const remReq = Number(get(["x-ratelimit-remaining-requests", "anthropic-ratelimit-requests-remaining", "ratelimit-remaining"]));
  const resetReqRaw = get(["x-ratelimit-reset-requests", "anthropic-ratelimit-requests-reset", "ratelimit-reset"]);
  const limitTok = Number(get(["x-ratelimit-limit-tokens", "anthropic-ratelimit-tokens-limit"]));
  const remTok = Number(get(["x-ratelimit-remaining-tokens", "anthropic-ratelimit-tokens-remaining"]));
  const resetTokRaw = get(["x-ratelimit-reset-tokens", "anthropic-ratelimit-tokens-reset"]);
  const retryAfterRaw = get(["retry-after"]);

  const hasAny =
    Number.isFinite(limitReq) && limitReq > 0 ||
    Number.isFinite(remReq) && remReq >= 0 ||
    Number.isFinite(limitTok) && limitTok > 0 ||
    Boolean(retryAfterRaw);
  if (!hasAny) return null;

  const now = Date.now();
  return {
    limitRequests: Number.isFinite(limitReq) && limitReq > 0 ? limitReq : null,
    remainingRequests: Number.isFinite(remReq) && remReq >= 0 ? remReq : null,
    resetRequestsAt: resetReqRaw ? now + parseDurationMs(resetReqRaw) : null,
    limitTokens: Number.isFinite(limitTok) && limitTok > 0 ? limitTok : null,
    remainingTokens: Number.isFinite(remTok) && remTok >= 0 ? remTok : null,
    resetTokensAt: resetTokRaw ? now + parseDurationMs(resetTokRaw) : null,
    retryAfterMs: retryAfterRaw ? parseDurationMs(retryAfterRaw) : 0,
    updatedAt: now,
  };
}

function createQuotaTracker({ state, save, emit }) {
  const ensureStore = () => {
    if (!state.quotaUsage || typeof state.quotaUsage !== "object") {
      state.quotaUsage = {};
    }
    return state.quotaUsage;
  };

  const prune = (entry, now) => {
    const dayAgo = now - 86400000;
    entry.timestamps = (entry.timestamps || []).filter((t) => t >= dayAgo).slice(-500);
    if (entry.cooldownUntil && entry.cooldownUntil <= now) entry.cooldownUntil = 0;
  };

  function record({ provider, modelId, headers, status = 200, promptTokens = 0, completionTokens = 0 }) {
    if (!provider || !modelId) return;
    const store = ensureStore();
    const key = `${provider}::${modelId}`;
    const now = Date.now();
    const entry = store[key] || {
      provider,
      modelId,
      timestamps: [],
      promptTokens: 0,
      completionTokens: 0,
      totalRequests: 0,
      lastUsedAt: 0,
      rateLimit: null,
      cooldownUntil: 0,
      lastStatus: 200,
    };
    prune(entry, now);
    entry.timestamps.push(now);
    entry.totalRequests = (entry.totalRequests || 0) + 1;
    entry.promptTokens = (entry.promptTokens || 0) + Math.max(0, Number(promptTokens) || 0);
    entry.completionTokens = (entry.completionTokens || 0) + Math.max(0, Number(completionTokens) || 0);
    entry.lastUsedAt = now;
    entry.lastStatus = status;

    const parsed = extractRateHeaders(headers);
    if (parsed) {
      entry.rateLimit = parsed;
      if (status === 429) {
        entry.cooldownUntil = now + Math.max(5000, parsed.retryAfterMs || 60000);
      }
    } else if (status === 429) {
      entry.cooldownUntil = now + 60000;
    }

    store[key] = entry;
    save().catch(() => {});
    emit("quota:update", snapshot());
  }

  function snapshot() {
    const store = ensureStore();
    const now = Date.now();
    const minAgo = now - 60000;
    const hourAgo = now - 3600000;
    const fiveHoursAgo = now - 5 * 3600000;
    const dayAgo = now - 86400000;

    // Collect configured cloud providers & models
    const providerMap = new Map();
    for (const k of state.apiKeys || []) {
      if (!providerMap.has(k.provider)) {
        providerMap.set(k.provider, {
          provider: k.provider,
          providerLabel: k.providerLabel || k.provider,
          keyName: k.name,
          tierDefault: PROVIDER_TIER_DEFAULTS[k.provider] || null,
          req1m: 0,
          req1h: 0,
          req5h: 0,
          req24h: 0,
          reset1mAt: 0,
          reset5hAt: 0,
          promptTokens: 0,
          completionTokens: 0,
          cooldownUntil: 0,
          models: [],
        });
      }
    }

    const seenKeys = new Set();
    const makeModelRow = (provider, modelId, rawEntry) => {
      const e = rawEntry || {};
      const ts = (e.timestamps || []).filter((t) => t >= dayAgo);
      const ts1m = ts.filter((t) => t >= minAgo);
      const ts1h = ts.filter((t) => t >= hourAgo);
      const ts5h = ts.filter((t) => t >= fiveHoursAgo);
      const req1m = ts1m.length;
      const req1h = ts1h.length;
      const req5h = ts5h.length;
      const req24h = ts.length;
      const tier = PROVIDER_TIER_DEFAULTS[provider] || null;
      const rl = e.rateLimit && e.rateLimit.updatedAt >= hourAgo ? e.rateLimit : null;
      const reset1mAt = rl?.resetRequestsAt && rl.resetRequestsAt > now
        ? rl.resetRequestsAt
        : ts1m.length
          ? ts1m[0] + 60000
          : 0;
      const reset5hAt = ts5h.length ? ts5h[0] + 5 * 3600000 : 0;
      return {
        provider,
        modelId,
        req1m,
        req1h,
        req5h,
        req24h,
        reset1mAt,
        reset5hAt,
        totalRequests: e.totalRequests || 0,
        promptTokens: e.promptTokens || 0,
        completionTokens: e.completionTokens || 0,
        lastUsedAt: e.lastUsedAt || 0,
        cooldownUntil: e.cooldownUntil && e.cooldownUntil > now ? e.cooldownUntil : 0,
        lastStatus: e.lastStatus || 200,
        rateLimit: rl,
        tierRpm: tier?.rpm || null,
        tierLabel: tier?.label || null,
      };
    };

    // First include entries with recorded usage
    for (const [key, entry] of Object.entries(store)) {
      seenKeys.add(key);
      const row = makeModelRow(entry.provider, entry.modelId, entry);
      if (!providerMap.has(entry.provider)) {
        providerMap.set(entry.provider, {
          provider: entry.provider,
          providerLabel: entry.provider,
          keyName: entry.provider,
          tierDefault: PROVIDER_TIER_DEFAULTS[entry.provider] || null,
          req1m: 0,
          req1h: 0,
          req5h: 0,
          req24h: 0,
          reset1mAt: 0,
          reset5hAt: 0,
          promptTokens: 0,
          completionTokens: 0,
          cooldownUntil: 0,
          models: [],
        });
      }
      const p = providerMap.get(entry.provider);
      p.req1m += row.req1m;
      p.req1h += row.req1h;
      p.req5h += row.req5h;
      p.req24h += row.req24h;
      if (row.reset1mAt && (!p.reset1mAt || row.reset1mAt < p.reset1mAt)) p.reset1mAt = row.reset1mAt;
      if (row.reset5hAt && (!p.reset5hAt || row.reset5hAt < p.reset5hAt)) p.reset5hAt = row.reset5hAt;
      p.promptTokens += row.promptTokens;
      p.completionTokens += row.completionTokens;
      if (row.cooldownUntil > p.cooldownUntil) p.cooldownUntil = row.cooldownUntil;
      p.models.push(row);
    }

    // Also include top configured models not yet called
    for (const k of state.apiKeys || []) {
      const p = providerMap.get(k.provider);
      if (!p) continue;
      for (const m of (k.models || []).slice(0, 12)) {
        const key = `${k.provider}::${m.id}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        p.models.push(makeModelRow(k.provider, m.id, null));
      }
    }

    const providers = [...providerMap.values()].map((p) => {
      p.models.sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0) || b.req24h - a.req24h || a.modelId.localeCompare(b.modelId));
      return p;
    });

    const totals = providers.reduce(
      (acc, p) => {
        acc.req1m += p.req1m;
        acc.req1h += p.req1h;
        acc.req5h += p.req5h;
        acc.req24h += p.req24h;
        acc.tokens += p.promptTokens + p.completionTokens;
        return acc;
      },
      { req1m: 0, req1h: 0, req5h: 0, req24h: 0, tokens: 0 },
    );

    return { generatedAt: now, totals, providers };
  }

  return { record, snapshot };
}

module.exports = { createQuotaTracker, extractRateHeaders, PROVIDER_TIER_DEFAULTS };
