import React, { useEffect, useState } from "react";
import { AlertTriangle, Gauge, RefreshCw, Settings } from "lucide-react";
import { ProviderIcon, detectModelBrand } from "./ProviderIcons";

export type QuotaModelRow = {
  provider: string;
  modelId: string;
  req1m: number;
  req1h: number;
  req24h: number;
  totalRequests: number;
  promptTokens: number;
  completionTokens: number;
  lastUsedAt: number;
  cooldownUntil: number;
  lastStatus: number;
  rateLimit: {
    limitRequests: number | null;
    remainingRequests: number | null;
    resetRequestsAt: number | null;
    limitTokens: number | null;
    remainingTokens: number | null;
    resetTokensAt: number | null;
    updatedAt: number;
  } | null;
  tierRpm: number | null;
  tierLabel: string | null;
};

export type QuotaProviderGroup = {
  provider: string;
  providerLabel: string;
  keyName: string;
  tierDefault: { rpm: number; label: string } | null;
  req1m: number;
  req1h: number;
  req24h: number;
  promptTokens: number;
  completionTokens: number;
  cooldownUntil: number;
  models: QuotaModelRow[];
};

export type QuotaSnapshot = {
  generatedAt: number;
  totals: { req1m: number; req1h: number; req24h: number; tokens: number };
  providers: QuotaProviderGroup[];
};

function fmtTokens(n: number): string {
  if (!n) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function fmtCooldown(until: number, now: number): string {
  const s = Math.max(0, Math.ceil((until - now) / 1000));
  if (s <= 0) return "";
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

export function QuotasPanel({
  snapshot,
  onRefresh,
  onOpenApiSettings,
}: {
  snapshot: QuotaSnapshot | null;
  onRefresh: () => void;
  onOpenApiSettings: () => void;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  const totals = snapshot?.totals || { req1m: 0, req1h: 0, req24h: 0, tokens: 0 };
  const providers = snapshot?.providers || [];

  return (
    <div className="quotas-panel">
      <div className="quotas-header">
        <div className="quotas-title-row">
          <Gauge size={16} />
          <div>
            <h3>Quotas & Consommation API</h3>
            <small>Suivi en direct des limites par minute, heure et modèle</small>
          </div>
        </div>
        <div className="quotas-header-actions">
          <button type="button" className="icon" title="Actualiser" onClick={onRefresh}>
            <RefreshCw size={14} />
          </button>
          <button type="button" className="icon" title="Gérer les clés API" onClick={onOpenApiSettings}>
            <Settings size={14} />
          </button>
        </div>
      </div>

      <div className="quotas-summary">
        <div className="quota-stat-card">
          <span>Dernière minute</span>
          <strong>{totals.req1m} req</strong>
        </div>
        <div className="quota-stat-card">
          <span>Dernière heure</span>
          <strong>{totals.req1h} req</strong>
        </div>
        <div className="quota-stat-card">
          <span>24 heures</span>
          <strong>{totals.req24h} req</strong>
        </div>
        <div className="quota-stat-card">
          <span>Tokens cumulés</span>
          <strong>{fmtTokens(totals.tokens)}</strong>
        </div>
      </div>

      <div className="quotas-body">
        {providers.length === 0 ? (
          <div className="quotas-empty">
            <p>Aucun fournisseur cloud connecté pour le moment.</p>
            <button type="button" className="secondary" onClick={onOpenApiSettings}>
              Connecter NVIDIA NIM ou une clé API
            </button>
          </div>
        ) : (
          providers.map((p) => {
            const rpmLimit = p.tierDefault?.rpm || null;
            const rpmPct = rpmLimit ? Math.min(100, Math.round((p.req1m / rpmLimit) * 100)) : 0;
            const cooling = p.cooldownUntil > now;
            return (
              <section className="quota-provider-card" key={p.provider}>
                <div className="quota-provider-head">
                  <div className="quota-provider-id">
                    <span className={`quota-prov-icon prov-bg-${p.provider}`}>
                      <ProviderIcon provider={p.provider} size={16} />
                    </span>
                    <div>
                      <strong>{p.providerLabel}</strong>
                      <small>
                        {p.tierDefault?.label || `${p.req1h} req/h · ${fmtTokens(p.promptTokens + p.completionTokens)} tok`}
                      </small>
                    </div>
                  </div>
                  <div className="quota-provider-right">
                    {cooling ? (
                      <span className="quota-pill warn">
                        <AlertTriangle size={11} /> Pause {fmtCooldown(p.cooldownUntil, now)}
                      </span>
                    ) : rpmLimit ? (
                      <span className={`quota-pill ${rpmPct >= 80 ? "warn" : "ok"}`}>
                        {p.req1m} / {rpmLimit} rpm
                      </span>
                    ) : (
                      <span className="quota-pill ok">{p.req1h} req/h</span>
                    )}
                  </div>
                </div>

                {rpmLimit && (
                  <div className="quota-bar-track" title={`${p.req1m} / ${rpmLimit} requêtes sur les 60 dernières secondes`}>
                    <div
                      className={`quota-bar-fill ${rpmPct >= 85 ? "danger" : rpmPct >= 60 ? "warn" : ""}`}
                      style={{ width: `${Math.max(rpmPct, p.req1m > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                )}

                <div className="quota-models-list">
                  {p.models.map((m) => {
                    const brand = detectModelBrand(m.modelId, m.provider);
                    const rl = m.rateLimit;
                    const headerLimit = rl?.limitRequests || null;
                    const headerRem = rl?.remainingRequests ?? null;
                    const headerUsedPct =
                      headerLimit && headerRem !== null
                        ? Math.min(100, Math.round(((headerLimit - headerRem) / headerLimit) * 100))
                        : m.tierRpm
                          ? Math.min(100, Math.round((m.req1m / m.tierRpm) * 100))
                          : 0;
                    const modelCooling = m.cooldownUntil > now;
                    return (
                      <div className="quota-model-row" key={m.modelId}>
                        <span className="quota-model-brand">
                          <ProviderIcon provider={brand} size={15} />
                        </span>
                        <div className="quota-model-info">
                          <div className="quota-model-top">
                            <strong title={m.modelId}>{m.modelId}</strong>
                            <span className="quota-model-nums">
                              {modelCooling
                                ? `429 · ${fmtCooldown(m.cooldownUntil, now)}`
                                : headerLimit && headerRem !== null
                                  ? `${headerRem}/${headerLimit} rest.`
                                  : `${m.req1h} req/h · ${fmtTokens(m.promptTokens + m.completionTokens)} tok`}
                            </span>
                          </div>
                          <div className="quota-mini-track">
                            <div
                              className={`quota-bar-fill ${headerUsedPct >= 85 || modelCooling ? "danger" : headerUsedPct >= 60 ? "warn" : ""}`}
                              style={{ width: `${modelCooling ? 100 : Math.max(headerUsedPct, m.req1m > 0 ? 4 : 0)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}
