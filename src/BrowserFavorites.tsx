import React, { useEffect, useState } from "react";
import { Globe, Plus, Star, X } from "lucide-react";

export type BookmarkEntry = {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  preview?: string;
  createdAt?: number;
  updatedAt?: number;
};

export function sameBookmarkUrl(a?: string, b?: string): boolean {
  if (!a || !b) return false;
  try {
    const ua = new URL(a);
    const ub = new URL(b);
    return (
      ua.origin === ub.origin &&
      ua.pathname.replace(/\/+$/, "") === ub.pathname.replace(/\/+$/, "") &&
      ua.search === ub.search
    );
  } catch {
    return a === b;
  }
}

export function bookmarkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function TabFavicon({
  favicon,
  loading,
  size = 14,
}: {
  favicon?: string;
  loading?: boolean;
  size?: number;
}) {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [favicon]);

  if (loading) {
    return <span className="tab-spinner" aria-hidden="true" />;
  }
  if (favicon && !broken) {
    return (
      <img
        className="tab-favicon"
        src={favicon}
        alt=""
        width={size}
        height={size}
        onError={() => setBroken(true)}
      />
    );
  }
  return <Globe size={Math.max(12, size - 1)} className="tab-favicon-fallback" />;
}

function BookmarkCard({
  bookmark,
  onOpen,
  onRemove,
}: {
  bookmark: BookmarkEntry;
  onOpen: (url: string) => void;
  onRemove: (id: string) => void;
}) {
  const [iconBroken, setIconBroken] = useState(false);
  useEffect(() => {
    setIconBroken(false);
  }, [bookmark.favicon]);
  const host = bookmarkHost(bookmark.url);
  const initial = (bookmark.title || host || "?").slice(0, 1).toUpperCase();

  return (
    <div className="bookmark-card">
      <button
        type="button"
        className="bookmark-card-main"
        onClick={() => onOpen(bookmark.url)}
        title={`${bookmark.title}\n${bookmark.url}`}
      >
        <div className="bookmark-preview">
          {bookmark.preview ? (
            <img
              className="bookmark-preview-img"
              src={bookmark.preview}
              alt=""
              loading="lazy"
            />
          ) : (
            <div className="bookmark-preview-placeholder">
              {bookmark.favicon && !iconBroken ? (
                <img
                  className="bookmark-placeholder-icon"
                  src={bookmark.favicon}
                  alt=""
                  onError={() => setIconBroken(true)}
                />
              ) : (
                <span className="bookmark-placeholder-initial">{initial}</span>
              )}
            </div>
          )}
        </div>
        <div className="bookmark-meta">
          <span className="bookmark-icon-wrap">
            {bookmark.favicon && !iconBroken ? (
              <img
                className="bookmark-meta-icon"
                src={bookmark.favicon}
                alt=""
                onError={() => setIconBroken(true)}
              />
            ) : (
              <Globe size={12} />
            )}
          </span>
          <span className="bookmark-meta-text">
            <strong>{bookmark.title || host}</strong>
            <small>{host}</small>
          </span>
        </div>
      </button>
      <button
        type="button"
        className="bookmark-remove"
        aria-label={`Retirer ${bookmark.title || host} des favoris`}
        title="Retirer des favoris"
        onClick={(e) => {
          e.stopPropagation();
          onRemove(bookmark.id);
        }}
      >
        <X size={12} />
      </button>
    </div>
  );
}

export function BookmarkGrid({
  bookmarks,
  onOpen,
  onAdd,
  onRemove,
}: {
  bookmarks: BookmarkEntry[];
  onOpen: (url: string) => void;
  onAdd: (url: string, title: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}) {
  const [adding, setAdding] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const u = newUrl.trim();
    if (!u || saving) return;
    setSaving(true);
    try {
      await onAdd(u, newTitle.trim());
      setNewUrl("");
      setNewTitle("");
      setAdding(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bookmarks-section">
      <div className="launchpad-section-title">
        <span>Favoris</span>
        <button
          type="button"
          className="bookmarks-add-trigger"
          onClick={() => setAdding((v) => !v)}
        >
          <Plus size={13} />
          <span>Ajouter</span>
        </button>
      </div>

      {adding && (
        <form className="bookmark-add-form" onSubmit={submit}>
          <input
            autoFocus
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            placeholder="https://exemple.com"
            aria-label="Adresse du favori"
          />
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Nom (optionnel)"
            aria-label="Nom du favori"
          />
          <div className="bookmark-add-actions">
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setAdding(false);
                setNewUrl("");
                setNewTitle("");
              }}
            >
              Annuler
            </button>
            <button
              type="submit"
              className="primary"
              disabled={!newUrl.trim() || saving}
            >
              Enregistrer
            </button>
          </div>
        </form>
      )}

      {bookmarks.length > 0 ? (
        <div className="bookmarks-grid">
          {bookmarks.map((b) => (
            <BookmarkCard
              key={b.id}
              bookmark={b}
              onOpen={onOpen}
              onRemove={onRemove}
            />
          ))}
        </div>
      ) : (
        !adding && (
          <button
            type="button"
            className="bookmarks-empty-card"
            onClick={() => setAdding(true)}
          >
            <Star size={14} />
            <span>
              Ajoutez vos sites favoris pour y accéder en un clic avec leur
              aperçu
            </span>
          </button>
        )
      )}
    </div>
  );
}
