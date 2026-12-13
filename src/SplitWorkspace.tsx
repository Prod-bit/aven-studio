import React, { useState } from "react";
import { Maximize2, X } from "lucide-react";

export type ExtraPanelMode =
  | "files"
  | "terminal"
  | "diff"
  | "agents"
  | "monitor"
  | "quotas"
  | "simulator"
  | "computer";

export type PaneItem =
  | { kind: "browser"; id: string }
  | { kind: "terminal"; id: string }
  | { kind: "panel"; mode: Exclude<ExtraPanelMode, "terminal"> };

export type SplitMode = "single" | "cols" | "rows" | "quad";

export type SplitState = {
  mode: SplitMode;
  panes: PaneItem[];
};

export type DropZone = "left" | "right" | "top" | "bottom" | "center";

export function paneKey(p: PaneItem): string {
  if (p.kind === "browser") return `browser:${p.id}`;
  if (p.kind === "terminal") return `terminal:${p.id}`;
  return `panel:${p.mode}`;
}

export function samePane(a: PaneItem, b: PaneItem): boolean {
  return paneKey(a) === paneKey(b);
}

export function applySplitDrop(
  current: SplitState,
  activeItem: PaneItem,
  dragged: PaneItem,
  zone: DropZone,
  targetIndex = 0,
): SplitState {
  const basePanes = current.mode === "single" ? [activeItem] : [...current.panes];

  if (zone === "center") {
    if (current.mode === "single") {
      return { mode: "single", panes: [dragged] };
    }
    const next = basePanes.map((p, i) => (i === targetIndex ? dragged : p));
    // Deduplicate while keeping dragged at targetIndex
    const deduped: PaneItem[] = [];
    for (let i = 0; i < next.length; i++) {
      if (i !== targetIndex && samePane(next[i], dragged)) continue;
      deduped.push(next[i]);
    }
    if (deduped.length <= 1) return { mode: "single", panes: deduped };
    return { mode: deduped.length > 2 ? "quad" : current.mode, panes: deduped.slice(0, 4) };
  }

  // Remove dragged from existing panes if already present
  const existing = basePanes.filter((p) => !samePane(p, dragged));
  if (!existing.length) {
    return { mode: "single", panes: [dragged] };
  }

  // Single -> 2-pane split (cols or rows)
  if (existing.length === 1) {
    const first = zone === "left" || zone === "top" ? dragged : existing[0];
    const second = zone === "left" || zone === "top" ? existing[0] : dragged;
    const mode: SplitMode = zone === "left" || zone === "right" ? "cols" : "rows";
    return { mode, panes: [first, second] };
  }

  // 2 or 3 panes -> Quad view (up to 4 panes)
  const insertAt =
    zone === "left" || zone === "top"
      ? Math.max(0, targetIndex)
      : Math.min(existing.length, targetIndex + 1);
  const next = [...existing];
  next.splice(insertAt, 0, dragged);
  return { mode: "quad", panes: next.slice(0, 4) };
}

export function removeSplitPane(current: SplitState, index: number): SplitState {
  const next = current.panes.filter((_, i) => i !== index);
  if (next.length <= 1) return { mode: "single", panes: next };
  if (next.length === 2 && current.mode === "quad") {
    return { mode: "cols", panes: next };
  }
  return { mode: current.mode, panes: next };
}

export function computeDropZone(rect: DOMRect, clientX: number, clientY: number): DropZone {
  const rx = (clientX - rect.left) / Math.max(1, rect.width);
  const ry = (clientY - rect.top) / Math.max(1, rect.height);
  if (rx < 0.28) return "left";
  if (rx > 0.72) return "right";
  if (ry < 0.28) return "top";
  if (ry > 0.72) return "bottom";
  return "center";
}

const ZONE_LABELS: Record<DropZone, string> = {
  left: "Fractionner à gauche",
  right: "Fractionner à droite",
  top: "Fractionner en haut",
  bottom: "Fractionner en bas",
  center: "Ouvrir dans ce volet",
};

export function SplitDropOverlay({
  active,
  paneIndex = 0,
  canQuad = false,
  onDropItem,
}: {
  active: boolean;
  paneIndex?: number;
  canQuad?: boolean;
  onDropItem: (zone: DropZone, paneIndex: number) => void;
}) {
  const [zone, setZone] = useState<DropZone | null>(null);
  if (!active) return null;

  return (
    <div
      className="split-drop-layer"
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        const rect = e.currentTarget.getBoundingClientRect();
        setZone(computeDropZone(rect, e.clientX, e.clientY));
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setZone(null);
      }}
      onDrop={(e) => {
        e.preventDefault();
        const rect = e.currentTarget.getBoundingClientRect();
        const finalZone = zone || computeDropZone(rect, e.clientX, e.clientY);
        setZone(null);
        onDropItem(finalZone, paneIndex);
      }}
    >
      {zone && (
        <div className={`split-drop-preview zone-${zone}`}>
          <span className="split-drop-badge">
            {canQuad && zone !== "center" ? "Ajouter en vue fractionnée" : ZONE_LABELS[zone]}
          </span>
        </div>
      )}
    </div>
  );
}

export function SplitPaneHeader({
  icon,
  title,
  onMaximize,
  onClose,
}: {
  icon: React.ReactNode;
  title: string;
  onMaximize: () => void;
  onClose: () => void;
}) {
  return (
    <div className="split-pane-header">
      <span className="split-pane-title">
        {icon}
        <span>{title}</span>
      </span>
      <div className="split-pane-actions">
        <button type="button" className="icon" title="Agrandir ce volet" onClick={onMaximize}>
          <Maximize2 size={12} />
        </button>
        <button type="button" className="icon" title="Fermer ce volet" onClick={onClose}>
          <X size={13} />
        </button>
      </div>
    </div>
  );
}
